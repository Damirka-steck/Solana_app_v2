use anchor_lang::prelude::*;
use anchor_spl::token::{self, Mint, MintTo, Token, TokenAccount, Transfer};

declare_id!("aSfgH8cQ5aqtShNxub1FseKnyk2FDsLMZckN2MgoMUf");

#[program]
pub mod realyield {
    use super::*;

    pub fn init_platform(ctx: Context<InitPlatform>) -> Result<()> {
        let p = &mut ctx.accounts.platform;
        p.authority = ctx.accounts.authority.key();
        p.verifier = ctx.accounts.authority.key();
        p.bump = ctx.bumps.platform;
        p.total_orders = 0;
        Ok(())
    }

    pub fn set_verifier(ctx: Context<SetVerifier>, new_verifier: Pubkey) -> Result<()> {
        ctx.accounts.platform.verifier = new_verifier; Ok(())
    }

    pub fn init_asset(
        ctx: Context<InitAsset>, name: String, description: String, image_url: String,
        total_shares: u64, price_per_share: u64, asset_type: String,
        proof_document_hash: String, proof_details: String,
    ) -> Result<()> {
        require!(name.len() <= 32, ErrorCode::NameTooLong);
        require!(description.len() <= 128, ErrorCode::DescriptionTooLong);
        require!(image_url.len() <= 128, ErrorCode::ImageUrlTooLong);
        require!(asset_type.len() <= 32, ErrorCode::FieldTooLong);
        require!(proof_document_hash.len() <= 64, ErrorCode::FieldTooLong);
        require!(proof_details.len() <= 128, ErrorCode::FieldTooLong);
        require!(total_shares > 0, ErrorCode::InvalidShares);
        require!(price_per_share > 0, ErrorCode::InvalidPrice);
        let a = &mut ctx.accounts.asset;
        a.owner = ctx.accounts.owner.key();
        a.mint = Pubkey::default(); a.vault = Pubkey::default();
        a.name = name; a.description = description; a.image_url = image_url;
        a.total_shares = total_shares; a.shares_sold = 0;
        a.price_per_share = price_per_share; a.total_yield_distributed = 0;
        a.bump = ctx.bumps.asset; a.mint_bump = 0; a.vault_bump = 0;
        a.is_active = false; a.created_at = Clock::get()?.unix_timestamp;
        a.asset_type = asset_type; a.proof_document_hash = proof_document_hash;
        a.proof_details = proof_details; a.is_verified = false;
        a.verified_by = Pubkey::default(); a.verified_at = 0;
        Ok(())
    }

    pub fn init_asset_mint(ctx: Context<InitAssetMint>) -> Result<()> {
        let a = &mut ctx.accounts.asset;
        a.mint = ctx.accounts.mint.key(); a.vault = ctx.accounts.vault.key();
        a.mint_bump = ctx.bumps.mint; a.vault_bump = ctx.bumps.vault;
        let ok = a.owner; let nb = a.name.as_bytes().to_vec();
        let b = a.bump; let t = a.total_shares;
        let seeds: &[&[u8]] = &[b"asset", ok.as_ref(), nb.as_ref(), &[b]];
        token::mint_to(CpiContext::new_with_signer(
            ctx.accounts.token_program.to_account_info(),
            MintTo { mint: ctx.accounts.mint.to_account_info(), to: ctx.accounts.vault.to_account_info(), authority: ctx.accounts.asset.to_account_info() },
            &[seeds],
        ), t)?;
        Ok(())
    }

    pub fn verify_asset(ctx: Context<VerifyAsset>, approved: bool) -> Result<()> {
        require!(ctx.accounts.verifier.key() == ctx.accounts.platform.verifier, ErrorCode::Unauthorized);
        require!(!ctx.accounts.asset.is_verified, ErrorCode::AlreadyVerified);
        if approved {
            let a = &mut ctx.accounts.asset;
            a.is_verified = true; a.is_active = true;
            a.verified_by = ctx.accounts.verifier.key();
            a.verified_at = Clock::get()?.unix_timestamp;
        }
        Ok(())
    }

    pub fn buy_shares(ctx: Context<BuyShares>, amount: u64) -> Result<()> {
        let ia = ctx.accounts.asset.is_active; let iv = ctx.accounts.asset.is_verified;
        let ss = ctx.accounts.asset.shares_sold; let ts = ctx.accounts.asset.total_shares;
        let pr = ctx.accounts.asset.price_per_share; let ok = ctx.accounts.asset.owner;
        let nc = ctx.accounts.asset.name.clone(); let b = ctx.accounts.asset.bump;
        let ak = ctx.accounts.asset.key();
        require!(ia, ErrorCode::AssetNotActive); require!(iv, ErrorCode::NotVerified);
        require!(amount > 0, ErrorCode::InvalidAmount);
        require!(ss + amount <= ts, ErrorCode::NotEnoughShares);
        let tc = amount.checked_mul(pr).ok_or(ErrorCode::Overflow)?;
        anchor_lang::system_program::transfer(CpiContext::new(ctx.accounts.system_program.to_account_info(),
            anchor_lang::system_program::Transfer { from: ctx.accounts.buyer.to_account_info(), to: ctx.accounts.asset_owner.to_account_info() }), tc)?;
        let seeds: &[&[u8]] = &[b"asset", ok.as_ref(), nc.as_bytes(), &[b]];
        token::transfer(CpiContext::new_with_signer(ctx.accounts.token_program.to_account_info(),
            Transfer { from: ctx.accounts.vault.to_account_info(), to: ctx.accounts.buyer_token_account.to_account_info(), authority: ctx.accounts.asset.to_account_info() },
            &[seeds]), amount)?;
        let h = &mut ctx.accounts.holder;
        h.owner = ctx.accounts.buyer.key(); h.asset = ak;
        h.shares = h.shares.checked_add(amount).ok_or(ErrorCode::Overflow)?; h.bump = ctx.bumps.holder;
        let a = &mut ctx.accounts.asset;
        a.shares_sold = ss.checked_add(amount).ok_or(ErrorCode::Overflow)?;
        Ok(())
    }

    pub fn deposit_yield(ctx: Context<DepositYield>, amount: u64) -> Result<()> {
        require!(ctx.accounts.asset.is_active, ErrorCode::AssetNotActive);
        require!(amount > 0, ErrorCode::InvalidAmount);
        anchor_lang::system_program::transfer(CpiContext::new(ctx.accounts.system_program.to_account_info(),
            anchor_lang::system_program::Transfer { from: ctx.accounts.owner.to_account_info(), to: ctx.accounts.yield_vault.to_account_info() }), amount)?;
        let a = &mut ctx.accounts.asset;
        a.total_yield_distributed = a.total_yield_distributed.checked_add(amount).ok_or(ErrorCode::Overflow)?;
        Ok(())
    }

    pub fn claim_yield(ctx: Context<ClaimYield>) -> Result<()> {
        let ty = ctx.accounts.asset.total_yield_distributed;
        let ts = ctx.accounts.asset.total_shares;
        let sh = ctx.accounts.holder.shares; let cl = ctx.accounts.holder.yield_claimed;
        let ak = ctx.accounts.asset.key();
        require!(ctx.accounts.asset.is_active, ErrorCode::AssetNotActive);
        require!(sh > 0, ErrorCode::NoShares);
        let e = (ty as u128).checked_mul(sh as u128).ok_or(ErrorCode::Overflow)?.checked_div(ts as u128).ok_or(ErrorCode::Overflow)? as u64;
        let c = e.checked_sub(cl).ok_or(ErrorCode::NothingToClaim)?;
        require!(c > 0, ErrorCode::NothingToClaim);
        let yb = ctx.bumps.yield_vault;
        let seeds: &[&[u8]] = &[b"yield_vault", ak.as_ref(), &[yb]];
        anchor_lang::system_program::transfer(CpiContext::new_with_signer(ctx.accounts.system_program.to_account_info(),
            anchor_lang::system_program::Transfer { from: ctx.accounts.yield_vault.to_account_info(), to: ctx.accounts.claimer.to_account_info() },
            &[seeds]), c)?;
        ctx.accounts.holder.yield_claimed = cl.checked_add(c).ok_or(ErrorCode::Overflow)?;
        Ok(())
    }

    pub fn deactivate_asset(ctx: Context<DeactivateAsset>) -> Result<()> {
        let asset = &ctx.accounts.asset;
        // Проверка: нельзя деактивировать если есть невыплаченный yield
        let yield_vault_balance = ctx.accounts.yield_vault.lamports();
        let rent_exempt = 890880; // минимальный rent-exempt для SystemAccount
        let real_balance = if yield_vault_balance > rent_exempt { yield_vault_balance - rent_exempt } else { 0 };
        require!(real_balance == 0, ErrorCode::YieldNotClaimed);
        ctx.accounts.asset.is_active = false; Ok(())
    }
    }

    // ═══ SECONDARY MARKET ═══

    pub fn create_sell_order(ctx: Context<CreateSellOrder>, amount: u64, price_per_share: u64) -> Result<()> {
        require!(amount > 0, ErrorCode::InvalidAmount);
        require!(price_per_share > 0, ErrorCode::InvalidPrice);
        require!(ctx.accounts.asset.is_active, ErrorCode::AssetNotActive);
        // Transfer tokens to escrow
        token::transfer(CpiContext::new(ctx.accounts.token_program.to_account_info(),
            Transfer { from: ctx.accounts.seller_token_account.to_account_info(), to: ctx.accounts.escrow.to_account_info(), authority: ctx.accounts.seller.to_account_info() }), amount)?;
        let o = &mut ctx.accounts.order;
        o.seller = ctx.accounts.seller.key(); o.asset = ctx.accounts.asset.key();
        o.mint = ctx.accounts.mint.key(); o.amount = amount;
        o.price_per_share = price_per_share; o.is_active = true;
        o.created_at = Clock::get()?.unix_timestamp;
        o.bump = ctx.bumps.order; o.escrow_bump = ctx.bumps.escrow;
        let p = &mut ctx.accounts.platform;
        p.total_orders = p.total_orders.checked_add(1).ok_or(ErrorCode::Overflow)?;
        Ok(())
    }

    pub fn execute_order(ctx: Context<ExecuteOrder>) -> Result<()> {
        let o = &ctx.accounts.order;
        require!(o.is_active, ErrorCode::OrderNotActive);
        let tc = o.amount.checked_mul(o.price_per_share).ok_or(ErrorCode::Overflow)?;
        let amt = o.amount;
        let okey = ctx.accounts.order.key();
        let eb = o.escrow_bump;
        let asset_key = o.asset;
        // SOL buyer -> seller
        anchor_lang::system_program::transfer(CpiContext::new(ctx.accounts.system_program.to_account_info(),
            anchor_lang::system_program::Transfer { from: ctx.accounts.buyer.to_account_info(), to: ctx.accounts.seller.to_account_info() }), tc)?;
        // Tokens escrow -> buyer
        let seeds: &[&[u8]] = &[b"escrow", okey.as_ref(), &[eb]];
        token::transfer(CpiContext::new_with_signer(ctx.accounts.token_program.to_account_info(),
            Transfer { from: ctx.accounts.escrow.to_account_info(), to: ctx.accounts.buyer_token_account.to_account_info(), authority: ctx.accounts.escrow.to_account_info() },
            &[seeds]), amt)?;
        // Update buyer holder
        let bh = &mut ctx.accounts.buyer_holder;
        bh.owner = ctx.accounts.buyer.key(); bh.asset = asset_key;
        bh.shares = bh.shares.checked_add(amt).ok_or(ErrorCode::Overflow)?; bh.bump = ctx.bumps.buyer_holder;
        // Proportional yield_claimed transfer
        let seller_shares_before = ctx.accounts.seller_holder.shares;
        let seller_yc = ctx.accounts.seller_holder.yield_claimed;
        let yt = if seller_shares_before > 0 {
            (seller_yc as u128).checked_mul(amt as u128).ok_or(ErrorCode::Overflow)?
                .checked_div(seller_shares_before as u128).ok_or(ErrorCode::Overflow)? as u64
        } else { 0 };
        ctx.accounts.seller_holder.shares = seller_shares_before.checked_sub(amt).ok_or(ErrorCode::Overflow)?;
        ctx.accounts.seller_holder.yield_claimed = seller_yc.checked_sub(yt).ok_or(ErrorCode::Overflow)?;
        bh.yield_claimed = bh.yield_claimed.checked_add(yt).ok_or(ErrorCode::Overflow)?;
        // Close order
        let ord = &mut ctx.accounts.order;
        ord.is_active = false;
        Ok(())
    }
    pub fn cancel_order(ctx: Context<CancelOrder>) -> Result<()> {
        let o = &ctx.accounts.order;
        require!(o.is_active, ErrorCode::OrderNotActive);
        require!(o.seller == ctx.accounts.seller.key(), ErrorCode::Unauthorized);
        let okey = ctx.accounts.order.key();
        let eb = o.escrow_bump; let amt = o.amount;
        let seeds: &[&[u8]] = &[b"escrow", okey.as_ref(), &[eb]];
        token::transfer(CpiContext::new_with_signer(ctx.accounts.token_program.to_account_info(),
            Transfer { from: ctx.accounts.escrow.to_account_info(), to: ctx.accounts.seller_token_account.to_account_info(), authority: ctx.accounts.escrow.to_account_info() },
            &[seeds]), amt)?;
        let ord = &mut ctx.accounts.order;
        ord.is_active = false;
        Ok(())
    }


// ═══ ACCOUNTS ═══

#[derive(Accounts)]
pub struct InitPlatform<'info> {
    #[account(mut)] pub authority: Signer<'info>,
    #[account(init, payer = authority, space = Platform::LEN, seeds = [b"platform"], bump)]
    pub platform: Box<Account<'info, Platform>>,
    pub system_program: Program<'info, System>,
}
#[derive(Accounts)]
pub struct SetVerifier<'info> {
    #[account(mut, constraint = authority.key() == platform.authority @ ErrorCode::Unauthorized)]
    pub authority: Signer<'info>,
    #[account(mut, seeds = [b"platform"], bump = platform.bump)]
    pub platform: Box<Account<'info, Platform>>,
}
#[derive(Accounts)]
#[instruction(name: String)]
pub struct InitAsset<'info> {
    #[account(mut)] pub owner: Signer<'info>,
    #[account(init, payer = owner, space = Asset::LEN, seeds = [b"asset", owner.key().as_ref(), name.as_bytes()], bump)]
    pub asset: Box<Account<'info, Asset>>,
    pub system_program: Program<'info, System>,
}
#[derive(Accounts)]
pub struct InitAssetMint<'info> {
    #[account(mut)] pub owner: Signer<'info>,
    #[account(mut, seeds = [b"asset", owner.key().as_ref(), asset.name.as_bytes()], bump = asset.bump, constraint = asset.owner == owner.key())]
    pub asset: Box<Account<'info, Asset>>,
    #[account(init, payer = owner, mint::decimals = 0, mint::authority = asset, seeds = [b"mint", asset.key().as_ref()], bump)]
    pub mint: Box<Account<'info, Mint>>,
    #[account(init, payer = owner, token::mint = mint, token::authority = asset, seeds = [b"vault", asset.key().as_ref()], bump)]
    pub vault: Box<Account<'info, TokenAccount>>,
    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
    pub rent: Sysvar<'info, Rent>,
}
#[derive(Accounts)]
pub struct VerifyAsset<'info> {
    #[account(mut)] pub verifier: Signer<'info>,
    #[account(seeds = [b"platform"], bump = platform.bump)]
    pub platform: Box<Account<'info, Platform>>,
    #[account(mut, seeds = [b"asset", asset.owner.as_ref(), asset.name.as_bytes()], bump = asset.bump)]
    pub asset: Box<Account<'info, Asset>>,
}
#[derive(Accounts)]
pub struct BuyShares<'info> {
    #[account(mut)] pub buyer: Signer<'info>,
    #[account(mut, seeds = [b"asset", asset.owner.as_ref(), asset.name.as_bytes()], bump = asset.bump)]
    pub asset: Box<Account<'info, Asset>>,
    /// CHECK: validated
    #[account(mut, constraint = asset_owner.key() == asset.owner)]
    pub asset_owner: AccountInfo<'info>,
    #[account(mut, seeds = [b"vault", asset.key().as_ref()], bump = asset.vault_bump)]
    pub vault: Box<Account<'info, TokenAccount>>,
    #[account(mut, constraint = buyer_token_account.mint == asset.mint, constraint = buyer_token_account.owner == buyer.key())]
    pub buyer_token_account: Box<Account<'info, TokenAccount>>,
    #[account(init_if_needed, payer = buyer, space = Holder::LEN, seeds = [b"holder", asset.key().as_ref(), buyer.key().as_ref()], bump)]
    pub holder: Box<Account<'info, Holder>>,
    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}
#[derive(Accounts)]
pub struct DepositYield<'info> {
    #[account(mut)] pub owner: Signer<'info>,
    #[account(mut, seeds = [b"asset", asset.owner.as_ref(), asset.name.as_bytes()], bump = asset.bump, constraint = asset.owner == owner.key())]
    pub asset: Box<Account<'info, Asset>>,
    /// CHECK: PDA
    #[account(mut, seeds = [b"yield_vault", asset.key().as_ref()], bump)]
    pub yield_vault: SystemAccount<'info>,
    pub system_program: Program<'info, System>,
}
#[derive(Accounts)]
pub struct ClaimYield<'info> {
    #[account(mut)] pub claimer: Signer<'info>,
    #[account(seeds = [b"asset", asset.owner.as_ref(), asset.name.as_bytes()], bump = asset.bump)]
    pub asset: Box<Account<'info, Asset>>,
    #[account(mut, seeds = [b"holder", asset.key().as_ref(), claimer.key().as_ref()], bump = holder.bump, constraint = holder.owner == claimer.key())]
    pub holder: Box<Account<'info, Holder>>,
    /// CHECK: PDA
    #[account(mut, seeds = [b"yield_vault", asset.key().as_ref()], bump)]
    pub yield_vault: SystemAccount<'info>,
    pub system_program: Program<'info, System>,
}
#[derive(Accounts)]
pub struct DeactivateAsset<'info> {
    #[account(mut, constraint = asset.owner == owner.key())]
    pub owner: Signer<'info>,
    #[account(mut, seeds = [b"asset", asset.owner.as_ref(), asset.name.as_bytes()], bump = asset.bump)]
    pub asset: Box<Account<'info, Asset>>,
    /// CHECK: yield vault to check balance
    #[account(seeds = [b"yield_vault", asset.key().as_ref()], bump)]
    pub yield_vault: SystemAccount<'info>,
}
// Secondary market
#[derive(Accounts)]
pub struct CreateSellOrder<'info> {
    #[account(mut)] pub seller: Signer<'info>,
    #[account(seeds = [b"asset", asset.owner.as_ref(), asset.name.as_bytes()], bump = asset.bump)]
    pub asset: Box<Account<'info, Asset>>,
    /// The mint account for the asset tokens
    pub mint: Box<Account<'info, Mint>>,
    #[account(mut, seeds = [b"platform"], bump = platform.bump)]
    pub platform: Box<Account<'info, Platform>>,
    #[account(
        init, payer = seller, space = SellOrder::LEN,
        seeds = [b"order", asset.key().as_ref(), seller.key().as_ref(), &platform.total_orders.to_le_bytes()],
        bump
    )]
    pub order: Box<Account<'info, SellOrder>>,
    #[account(
        init, payer = seller,
        token::mint = mint, token::authority = escrow,
        seeds = [b"escrow", order.key().as_ref()], bump
    )]
    pub escrow: Box<Account<'info, TokenAccount>>,
    #[account(mut, constraint = seller_token_account.mint == mint.key(), constraint = seller_token_account.owner == seller.key())]
    pub seller_token_account: Box<Account<'info, TokenAccount>>,
    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
    pub rent: Sysvar<'info, Rent>,
}
#[derive(Accounts)]
pub struct ExecuteOrder<'info> {
    #[account(mut)] pub buyer: Signer<'info>,
    #[account(mut)] pub order: Box<Account<'info, SellOrder>>,
    /// CHECK: validated
    #[account(mut, constraint = seller.key() == order.seller)]
    pub seller: AccountInfo<'info>,
    #[account(seeds = [b"asset", asset.owner.as_ref(), asset.name.as_bytes()], bump = asset.bump)]
    pub asset: Box<Account<'info, Asset>>,
    #[account(mut, seeds = [b"escrow", order.key().as_ref()], bump = order.escrow_bump)]
    pub escrow: Box<Account<'info, TokenAccount>>,
    #[account(mut, constraint = buyer_token_account.mint == order.mint, constraint = buyer_token_account.owner == buyer.key())]
    pub buyer_token_account: Box<Account<'info, TokenAccount>>,
    #[account(init_if_needed, payer = buyer, space = Holder::LEN, seeds = [b"holder", order.asset.as_ref(), buyer.key().as_ref()], bump)]
    pub buyer_holder: Box<Account<'info, Holder>>,
    #[account(mut, seeds = [b"holder", order.asset.as_ref(), order.seller.as_ref()], bump = seller_holder.bump)]
    pub seller_holder: Box<Account<'info, Holder>>,
    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}
#[derive(Accounts)]
pub struct CancelOrder<'info> {
    #[account(mut)] pub seller: Signer<'info>,
    #[account(mut, constraint = order.seller == seller.key())]
    pub order: Box<Account<'info, SellOrder>>,
    #[account(mut, seeds = [b"escrow", order.key().as_ref()], bump = order.escrow_bump)]
    pub escrow: Box<Account<'info, TokenAccount>>,
    #[account(mut, constraint = seller_token_account.mint == order.mint, constraint = seller_token_account.owner == seller.key())]
    pub seller_token_account: Box<Account<'info, TokenAccount>>,
    pub token_program: Program<'info, Token>,
}

// ═══ STATE ═══

#[account]
pub struct Platform { pub authority: Pubkey, pub verifier: Pubkey, pub bump: u8, pub total_orders: u64 }
impl Platform { pub const LEN: usize = 8 + 32+32+1+8 + 16; }

#[account]
pub struct Asset {
    pub owner: Pubkey, pub mint: Pubkey, pub vault: Pubkey,
    pub name: String, pub description: String, pub image_url: String,
    pub total_shares: u64, pub shares_sold: u64, pub price_per_share: u64, pub total_yield_distributed: u64,
    pub bump: u8, pub mint_bump: u8, pub vault_bump: u8, pub is_active: bool, pub created_at: i64,
    pub asset_type: String, pub proof_document_hash: String, pub proof_details: String,
    pub is_verified: bool, pub verified_by: Pubkey, pub verified_at: i64,
}
impl Asset {
    pub const LEN: usize = 8 + 32+32+32 + (4+32)+(4+128)+(4+128) + 8+8+8+8 + 1+1+1+1+8 + (4+32)+(4+64)+(4+128) + 1+32+8 + 64;
}

#[account]
pub struct Holder { pub owner: Pubkey, pub asset: Pubkey, pub shares: u64, pub yield_claimed: u64, pub bump: u8 }
impl Holder { pub const LEN: usize = 8 + 32+32+8+8+1 + 16; }

#[account]
pub struct SellOrder {
    pub seller: Pubkey, pub asset: Pubkey, pub mint: Pubkey,
    pub amount: u64, pub price_per_share: u64, pub is_active: bool,
    pub created_at: i64, pub bump: u8, pub escrow_bump: u8,
}
impl SellOrder { pub const LEN: usize = 8 + 32+32+32 + 8+8+1+8+1+1 + 16; }

#[error_code]
pub enum ErrorCode {
    #[msg("Name too long")] NameTooLong, #[msg("Desc too long")] DescriptionTooLong,
    #[msg("URL too long")] ImageUrlTooLong, #[msg("Field too long")] FieldTooLong,
    #[msg("Invalid shares")] InvalidShares, #[msg("Invalid price")] InvalidPrice,
    #[msg("Invalid amount")] InvalidAmount, #[msg("Not enough")] NotEnoughShares,
    #[msg("Not active")] AssetNotActive, #[msg("Not verified")] NotVerified,
    #[msg("Already verified")] AlreadyVerified, #[msg("Unauthorized")] Unauthorized,
    #[msg("Overflow")] Overflow, #[msg("Bad mint")] InvalidMint,
    #[msg("Bad owner")] InvalidOwner, #[msg("No shares")] NoShares,
    #[msg("Nothing")] NothingToClaim, #[msg("Order not active")] OrderNotActive,
    #[msg("Yield not claimed")] YieldNotClaimed,
}

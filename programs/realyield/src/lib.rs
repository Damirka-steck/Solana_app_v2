use anchor_lang::prelude::*;
use anchor_spl::token::{self, Mint, MintTo, Token, TokenAccount, Transfer};

declare_id!("8KMt9eQjR6FTUz1GsQksgZqVPbEwiTTE8YGAd9qCqfB8");

#[program]
pub mod realyield {
    use super::*;

    pub fn init_asset(
        ctx: Context<InitAsset>,
        name: String,
        description: String,
        image_url: String,
        total_shares: u64,
        price_per_share: u64,
    ) -> Result<()> {
        require!(name.len() <= 32, ErrorCode::NameTooLong);
        require!(description.len() <= 128, ErrorCode::DescriptionTooLong);
        require!(image_url.len() <= 128, ErrorCode::ImageUrlTooLong);
        require!(total_shares > 0, ErrorCode::InvalidShares);
        require!(price_per_share > 0, ErrorCode::InvalidPrice);

        let asset = &mut ctx.accounts.asset;
        asset.owner = ctx.accounts.owner.key();
        asset.mint = Pubkey::default();
        asset.vault = Pubkey::default();
        asset.name = name;
        asset.description = description;
        asset.image_url = image_url;
        asset.total_shares = total_shares;
        asset.shares_sold = 0;
        asset.price_per_share = price_per_share;
        asset.total_yield_distributed = 0;
        asset.bump = ctx.bumps.asset;
        asset.mint_bump = 0;
        asset.vault_bump = 0;
        asset.is_active = false;
        asset.created_at = Clock::get()?.unix_timestamp;
        Ok(())
    }

    pub fn init_asset_mint(ctx: Context<InitAssetMint>) -> Result<()> {
        let asset = &mut ctx.accounts.asset;
        asset.mint = ctx.accounts.mint.key();
        asset.vault = ctx.accounts.vault.key();
        asset.mint_bump = ctx.bumps.mint;
        asset.vault_bump = ctx.bumps.vault;
        asset.is_active = true;

        let owner_key = asset.owner;
        let name_bytes = asset.name.as_bytes().to_vec();
        let bump = asset.bump;
        let total = asset.total_shares;

        let seeds: &[&[u8]] = &[b"asset", owner_key.as_ref(), name_bytes.as_ref(), &[bump]];
        token::mint_to(
            CpiContext::new_with_signer(
                ctx.accounts.token_program.to_account_info(),
                MintTo {
                    mint: ctx.accounts.mint.to_account_info(),
                    to: ctx.accounts.vault.to_account_info(),
                    authority: ctx.accounts.asset.to_account_info(),
                },
                &[seeds],
            ),
            total,
        )?;
        Ok(())
    }

    pub fn buy_shares(ctx: Context<BuyShares>, amount: u64) -> Result<()> {
        let is_active = ctx.accounts.asset.is_active;
        let shares_sold = ctx.accounts.asset.shares_sold;
        let total_shares = ctx.accounts.asset.total_shares;
        let price = ctx.accounts.asset.price_per_share;
        let owner_key = ctx.accounts.asset.owner;
        let name_clone = ctx.accounts.asset.name.clone();
        let bump = ctx.accounts.asset.bump;
        let asset_key = ctx.accounts.asset.key();

        require!(is_active, ErrorCode::AssetNotActive);
        require!(amount > 0, ErrorCode::InvalidAmount);
        require!(shares_sold + amount <= total_shares, ErrorCode::NotEnoughShares);

        let total_cost = amount.checked_mul(price).ok_or(ErrorCode::Overflow)?;

        anchor_lang::system_program::transfer(
            CpiContext::new(
                ctx.accounts.system_program.to_account_info(),
                anchor_lang::system_program::Transfer {
                    from: ctx.accounts.buyer.to_account_info(),
                    to: ctx.accounts.asset_owner.to_account_info(),
                },
            ),
            total_cost,
        )?;

        let seeds: &[&[u8]] = &[b"asset", owner_key.as_ref(), name_clone.as_bytes(), &[bump]];
        token::transfer(
            CpiContext::new_with_signer(
                ctx.accounts.token_program.to_account_info(),
                Transfer {
                    from: ctx.accounts.vault.to_account_info(),
                    to: ctx.accounts.buyer_token_account.to_account_info(),
                    authority: ctx.accounts.asset.to_account_info(),
                },
                &[seeds],
            ),
            amount,
        )?;

        let holder = &mut ctx.accounts.holder;
        holder.owner = ctx.accounts.buyer.key();
        holder.asset = asset_key;
        holder.shares = holder.shares.checked_add(amount).ok_or(ErrorCode::Overflow)?;
        holder.bump = ctx.bumps.holder;

        let asset = &mut ctx.accounts.asset;
        asset.shares_sold = shares_sold.checked_add(amount).ok_or(ErrorCode::Overflow)?;
        Ok(())
    }

    /// Владелец вносит доход — SOL идёт на yield_vault PDA, принадлежащий программе
    pub fn deposit_yield(ctx: Context<DepositYield>, amount: u64) -> Result<()> {
        require!(ctx.accounts.asset.is_active, ErrorCode::AssetNotActive);
        require!(amount > 0, ErrorCode::InvalidAmount);

        // Переводим SOL на yield_vault через init_if_needed — vault уже принадлежит программе
        anchor_lang::system_program::transfer(
            CpiContext::new(
                ctx.accounts.system_program.to_account_info(),
                anchor_lang::system_program::Transfer {
                    from: ctx.accounts.owner.to_account_info(),
                    to: ctx.accounts.yield_vault.to_account_info(),
                },
            ),
            amount,
        )?;

        let asset = &mut ctx.accounts.asset;
        asset.total_yield_distributed = asset.total_yield_distributed.checked_add(amount).ok_or(ErrorCode::Overflow)?;
        Ok(())
    }

    /// Держатель забирает доход — программа подписывает перевод из yield_vault
    pub fn claim_yield(ctx: Context<ClaimYield>) -> Result<()> {
        let total_yield = ctx.accounts.asset.total_yield_distributed;
        let total_shares = ctx.accounts.asset.total_shares;
        let shares = ctx.accounts.holder.shares;
        let already_claimed = ctx.accounts.holder.yield_claimed;
        let asset_key = ctx.accounts.asset.key();

        require!(ctx.accounts.asset.is_active, ErrorCode::AssetNotActive);
        require!(shares > 0, ErrorCode::NoShares);

        let entitled = (total_yield as u128)
            .checked_mul(shares as u128).ok_or(ErrorCode::Overflow)?
            .checked_div(total_shares as u128).ok_or(ErrorCode::Overflow)? as u64;
        let claimable = entitled.checked_sub(already_claimed).ok_or(ErrorCode::NothingToClaim)?;
        require!(claimable > 0, ErrorCode::NothingToClaim);

        // Используем PDA подпись для перевода из yield_vault
        let yield_vault_bump = ctx.bumps.yield_vault;
        let seeds: &[&[u8]] = &[b"yield_vault", asset_key.as_ref(), &[yield_vault_bump]];

        anchor_lang::system_program::transfer(
            CpiContext::new_with_signer(
                ctx.accounts.system_program.to_account_info(),
                anchor_lang::system_program::Transfer {
                    from: ctx.accounts.yield_vault.to_account_info(),
                    to: ctx.accounts.claimer.to_account_info(),
                },
                &[seeds],
            ),
            claimable,
        )?;

        ctx.accounts.holder.yield_claimed = already_claimed.checked_add(claimable).ok_or(ErrorCode::Overflow)?;
        Ok(())
    }

    pub fn deactivate_asset(ctx: Context<DeactivateAsset>) -> Result<()> {
        ctx.accounts.asset.is_active = false;
        Ok(())
    }
}

#[derive(Accounts)]
#[instruction(name: String)]
pub struct InitAsset<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,
    #[account(init, payer = owner, space = Asset::LEN, seeds = [b"asset", owner.key().as_ref(), name.as_bytes()], bump)]
    pub asset: Box<Account<'info, Asset>>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct InitAssetMint<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,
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
pub struct BuyShares<'info> {
    #[account(mut)]
    pub buyer: Signer<'info>,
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
    #[account(mut)]
    pub owner: Signer<'info>,
    #[account(mut, seeds = [b"asset", asset.owner.as_ref(), asset.name.as_bytes()], bump = asset.bump, constraint = asset.owner == owner.key())]
    pub asset: Box<Account<'info, Asset>>,
    /// CHECK: PDA owned by system program, receives SOL
    #[account(mut, seeds = [b"yield_vault", asset.key().as_ref()], bump)]
    pub yield_vault: SystemAccount<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct ClaimYield<'info> {
    #[account(mut)]
    pub claimer: Signer<'info>,
    #[account(seeds = [b"asset", asset.owner.as_ref(), asset.name.as_bytes()], bump = asset.bump)]
    pub asset: Box<Account<'info, Asset>>,
    #[account(mut, seeds = [b"holder", asset.key().as_ref(), claimer.key().as_ref()], bump = holder.bump, constraint = holder.owner == claimer.key())]
    pub holder: Box<Account<'info, Holder>>,
    /// CHECK: PDA — yield vault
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
}

#[account]
pub struct Asset {
    pub owner: Pubkey, pub mint: Pubkey, pub vault: Pubkey,
    pub name: String, pub description: String, pub image_url: String,
    pub total_shares: u64, pub shares_sold: u64, pub price_per_share: u64,
    pub total_yield_distributed: u64,
    pub bump: u8, pub mint_bump: u8, pub vault_bump: u8,
    pub is_active: bool, pub created_at: i64,
}
impl Asset {
    pub const LEN: usize = 8 + 32+32+32 + (4+32)+(4+128)+(4+128) + 8+8+8+8 + 1+1+1+1+8 + 32;
}

#[account]
pub struct Holder {
    pub owner: Pubkey, pub asset: Pubkey,
    pub shares: u64, pub yield_claimed: u64, pub bump: u8,
}
impl Holder {
    pub const LEN: usize = 8 + 32+32+8+8+1 + 16;
}

#[error_code]
pub enum ErrorCode {
    #[msg("Name too long")] NameTooLong,
    #[msg("Desc too long")] DescriptionTooLong,
    #[msg("URL too long")] ImageUrlTooLong,
    #[msg("Invalid shares")] InvalidShares,
    #[msg("Invalid price")] InvalidPrice,
    #[msg("Invalid amount")] InvalidAmount,
    #[msg("Not enough")] NotEnoughShares,
    #[msg("Not active")] AssetNotActive,
    #[msg("Unauth")] Unauthorized,
    #[msg("Overflow")] Overflow,
    #[msg("Bad mint")] InvalidMint,
    #[msg("Bad owner")] InvalidOwner,
    #[msg("No shares")] NoShares,
    #[msg("Nothing")] NothingToClaim,
}

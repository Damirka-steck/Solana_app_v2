import { useCallback, useMemo } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { PublicKey, SystemProgram, SYSVAR_RENT_PUBKEY } from "@solana/web3.js";
import { TOKEN_PROGRAM_ID, getAssociatedTokenAddress, createAssociatedTokenAccountInstruction } from "@solana/spl-token";
import { Program, AnchorProvider, BN, web3 } from "@coral-xyz/anchor";
import idlJson from "@/lib/idl.json";
import { PROGRAM_ID, LAMPORTS_PER_SOL } from "@/lib/constants";
import { Asset, Holder, CreateAssetParams } from "@/types";

export function useProgram() {
  const { connection } = useConnection();
  const wallet = useWallet();

  const provider = useMemo(() => {
    if (!wallet.publicKey || !wallet.signTransaction) return null;
    return new AnchorProvider(connection, wallet as any, { commitment: "confirmed" });
  }, [connection, wallet]);

  const program = useMemo(() => {
    if (!provider) return null;
    try { return new Program(idlJson as any, provider); }
    catch (e) { console.warn("Program init error:", e); return null; }
  }, [provider]);

  const getAssetPDA = useCallback((owner: PublicKey, name: string) => {
    return PublicKey.findProgramAddressSync([Buffer.from("asset"), owner.toBuffer(), Buffer.from(name)], PROGRAM_ID);
  }, []);
  const getMintPDA = useCallback((assetPDA: PublicKey) => {
    return PublicKey.findProgramAddressSync([Buffer.from("mint"), assetPDA.toBuffer()], PROGRAM_ID);
  }, []);
  const getVaultPDA = useCallback((assetPDA: PublicKey) => {
    return PublicKey.findProgramAddressSync([Buffer.from("vault"), assetPDA.toBuffer()], PROGRAM_ID);
  }, []);
  const getHolderPDA = useCallback((assetPDA: PublicKey, owner: PublicKey) => {
    return PublicKey.findProgramAddressSync([Buffer.from("holder"), assetPDA.toBuffer(), owner.toBuffer()], PROGRAM_ID);
  }, []);
  const getYieldVaultPDA = useCallback((assetPDA: PublicKey) => {
    return PublicKey.findProgramAddressSync([Buffer.from("yield_vault"), assetPDA.toBuffer()], PROGRAM_ID);
  }, []);

  const createAsset = useCallback(async (params: CreateAssetParams) => {
    if (!program || !wallet.publicKey) throw new Error("Wallet not connected");
    const { name, description, imageUrl, totalShares, pricePerShare } = params;
    const priceInLamports = new BN(pricePerShare * LAMPORTS_PER_SOL);
    const [assetPDA] = getAssetPDA(wallet.publicKey, name);
    const [mintPDA] = getMintPDA(assetPDA);
    const [vaultPDA] = getVaultPDA(assetPDA);

    // Step 1: init_asset
    await program.methods
      .initAsset(name, description, imageUrl, new BN(totalShares), priceInLamports)
      .accounts({
        owner: wallet.publicKey,
        asset: assetPDA,
        systemProgram: SystemProgram.programId,
      })
      .rpc();

    // Step 2: init_asset_mint
    const tx2 = await program.methods
      .initAssetMint()
      .accounts({
        owner: wallet.publicKey,
        asset: assetPDA,
        mint: mintPDA,
        vault: vaultPDA,
        tokenProgram: TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
        rent: SYSVAR_RENT_PUBKEY,
      })
      .rpc();

    return { tx: tx2, assetPDA };
  }, [program, wallet.publicKey, getAssetPDA, getMintPDA, getVaultPDA]);

  const buyShares = useCallback(async (asset: Asset, amount: number) => {
    if (!program || !wallet.publicKey) throw new Error("Wallet not connected");
    const [assetPDA] = getAssetPDA(asset.owner, asset.name);
    const [vaultPDA] = getVaultPDA(assetPDA);
    const [holderPDA] = getHolderPDA(assetPDA, wallet.publicKey);
    const buyerATA = await getAssociatedTokenAddress(asset.mint, wallet.publicKey);
    const ataInfo = await connection.getAccountInfo(buyerATA);
    const tx = new web3.Transaction();
    if (!ataInfo) {
      tx.add(createAssociatedTokenAccountInstruction(wallet.publicKey, buyerATA, wallet.publicKey, asset.mint));
    }
    const buyIx = await program.methods.buyShares(new BN(amount)).accounts({
      buyer: wallet.publicKey, asset: assetPDA, assetOwner: asset.owner,
      vault: vaultPDA, buyerTokenAccount: buyerATA, holder: holderPDA,
      tokenProgram: TOKEN_PROGRAM_ID, systemProgram: SystemProgram.programId,
    }).instruction();
    tx.add(buyIx);
    const sig = await wallet.sendTransaction(tx, connection);
    await connection.confirmTransaction(sig, "confirmed");
    return sig;
  }, [program, wallet, connection, getAssetPDA, getVaultPDA, getHolderPDA]);

  const depositYield = useCallback(async (asset: Asset, amountSOL: number) => {
    if (!program || !wallet.publicKey) throw new Error("Wallet not connected");
    const [assetPDA] = getAssetPDA(asset.owner, asset.name);
    const [yieldVaultPDA] = getYieldVaultPDA(assetPDA);
    return await program.methods.depositYield(new BN(amountSOL * LAMPORTS_PER_SOL)).accounts({
      owner: wallet.publicKey, asset: assetPDA, yieldVault: yieldVaultPDA, systemProgram: SystemProgram.programId,
    }).rpc();
  }, [program, wallet.publicKey, getAssetPDA, getYieldVaultPDA]);

  const claimYield = useCallback(async (asset: Asset) => {
    if (!program || !wallet.publicKey) throw new Error("Wallet not connected");
    const [assetPDA] = getAssetPDA(asset.owner, asset.name);
    const [holderPDA] = getHolderPDA(assetPDA, wallet.publicKey);
    const [yieldVaultPDA] = getYieldVaultPDA(assetPDA);
    return await program.methods.claimYield().accounts({
      claimer: wallet.publicKey, asset: assetPDA, holder: holderPDA, yieldVault: yieldVaultPDA, systemProgram: SystemProgram.programId,
    }).rpc();
  }, [program, wallet.publicKey, getAssetPDA, getHolderPDA, getYieldVaultPDA]);

  const fetchAllAssets = useCallback(async (): Promise<Asset[]> => {
    if (!program) return [];
    try {
      const accounts = await program.account.asset.all();
      return accounts.map((acc: any) => ({
        publicKey: acc.publicKey, owner: acc.account.owner, mint: acc.account.mint,
        vault: acc.account.vault, name: acc.account.name, description: acc.account.description,
        imageUrl: acc.account.imageUrl, totalShares: acc.account.totalShares.toNumber(),
        sharesSold: acc.account.sharesSold.toNumber(), pricePerShare: acc.account.pricePerShare.toNumber(),
        totalYieldDistributed: acc.account.totalYieldDistributed.toNumber(),
        isActive: acc.account.isActive, createdAt: acc.account.createdAt.toNumber(),
        bump: acc.account.bump, mintBump: acc.account.mintBump, vaultBump: acc.account.vaultBump,
      }));
    } catch (e) { console.error("Fetch error:", e); return []; }
  }, [program]);

  const fetchHolder = useCallback(async (assetPDA: PublicKey, owner: PublicKey): Promise<Holder | null> => {
    if (!program) return null;
    try {
      const [holderPDA] = getHolderPDA(assetPDA, owner);
      const acc = await program.account.holder.fetch(holderPDA);
      return { publicKey: holderPDA, owner: (acc as any).owner, asset: (acc as any).asset,
        shares: (acc as any).shares.toNumber(), yieldClaimed: (acc as any).yieldClaimed.toNumber(), bump: (acc as any).bump };
    } catch { return null; }
  }, [program, getHolderPDA]);

  return { program, provider, createAsset, buyShares, depositYield, claimYield, fetchAllAssets, fetchHolder, getAssetPDA, getYieldVaultPDA };
}

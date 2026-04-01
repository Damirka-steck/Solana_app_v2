import { useCallback, useMemo } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { PublicKey, SystemProgram, SYSVAR_RENT_PUBKEY } from "@solana/web3.js";
import { TOKEN_PROGRAM_ID, getAssociatedTokenAddress, createAssociatedTokenAccountInstruction } from "@solana/spl-token";
import { Program, AnchorProvider, BN, web3 } from "@coral-xyz/anchor";
import idlJson from "@/lib/idl.json";
import { PROGRAM_ID, LAMPORTS_PER_SOL } from "@/lib/constants";
import { Asset, Holder, Platform, SellOrder, CreateAssetParams } from "@/types";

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
    catch (e) { console.warn("Program init:", e); return null; }
  }, [provider]);

  const getPlatformPDA = useCallback(() => PublicKey.findProgramAddressSync([Buffer.from("platform")], PROGRAM_ID), []);
  const getAssetPDA = useCallback((owner: PublicKey, name: string) => PublicKey.findProgramAddressSync([Buffer.from("asset"), owner.toBuffer(), Buffer.from(name)], PROGRAM_ID), []);
  const getMintPDA = useCallback((a: PublicKey) => PublicKey.findProgramAddressSync([Buffer.from("mint"), a.toBuffer()], PROGRAM_ID), []);
  const getVaultPDA = useCallback((a: PublicKey) => PublicKey.findProgramAddressSync([Buffer.from("vault"), a.toBuffer()], PROGRAM_ID), []);
  const getHolderPDA = useCallback((a: PublicKey, o: PublicKey) => PublicKey.findProgramAddressSync([Buffer.from("holder"), a.toBuffer(), o.toBuffer()], PROGRAM_ID), []);
  const getYieldVaultPDA = useCallback((a: PublicKey) => PublicKey.findProgramAddressSync([Buffer.from("yield_vault"), a.toBuffer()], PROGRAM_ID), []);

  const getOrderPDA = useCallback((asset: PublicKey, seller: PublicKey, orderIndex: number) => {
    const buf = Buffer.alloc(8);
    buf.writeBigUInt64LE(BigInt(orderIndex));
    return PublicKey.findProgramAddressSync([Buffer.from("order"), asset.toBuffer(), seller.toBuffer(), buf], PROGRAM_ID);
  }, []);
  const getEscrowPDA = useCallback((order: PublicKey) => PublicKey.findProgramAddressSync([Buffer.from("escrow"), order.toBuffer()], PROGRAM_ID), []);

  const initPlatform = useCallback(async () => {
    if (!program || !wallet.publicKey) throw new Error("Not connected");
    const [p] = getPlatformPDA();
    return await program.methods.initPlatform().accounts({ authority: wallet.publicKey, platform: p, systemProgram: SystemProgram.programId }).rpc();
  }, [program, wallet.publicKey, getPlatformPDA]);

  const fetchPlatform = useCallback(async (): Promise<Platform | null> => {
    if (!program) return null;
    try {
      const [p] = getPlatformPDA();
      const acc = await program.account.platform.fetch(p);
  const deactivateAsset = useCallback(async (asset: Asset) => {
    if (!program || !wallet.publicKey) throw new Error("Not connected");
    const [assetPDA] = getAssetPDA(asset.owner, asset.name);
    const [yieldVaultPDA] = getYieldVaultPDA(assetPDA);
    return await program.methods.deactivateAsset().accounts({
      owner: wallet.publicKey, asset: assetPDA, yieldVault: yieldVaultPDA,
    }).rpc();
  }, [program, wallet.publicKey, getAssetPDA, getYieldVaultPDA]);
      return { authority: (acc as any).authority, verifier: (acc as any).verifier, bump: (acc as any).bump, totalOrders: (acc as any).totalOrders?.toNumber?.() || 0 };
    } catch { return null; }
  }, [program, getPlatformPDA]);

  const createAsset = useCallback(async (params: CreateAssetParams) => {
    if (!program || !wallet.publicKey) throw new Error("Not connected");
    const { name, description, imageUrl, totalShares, pricePerShare, assetType, proofDocumentHash, proofDetails } = params;
    const price = new BN(pricePerShare * LAMPORTS_PER_SOL);
    const [assetPDA] = getAssetPDA(wallet.publicKey, name);
    const [mintPDA] = getMintPDA(assetPDA);
    const [vaultPDA] = getVaultPDA(assetPDA);
    await program.methods.initAsset(name, description, imageUrl, new BN(totalShares), price, assetType, proofDocumentHash, proofDetails)
      .accounts({ owner: wallet.publicKey, asset: assetPDA, systemProgram: SystemProgram.programId }).rpc();
    const tx2 = await program.methods.initAssetMint().accounts({
      owner: wallet.publicKey, asset: assetPDA, mint: mintPDA, vault: vaultPDA,
      tokenProgram: TOKEN_PROGRAM_ID, systemProgram: SystemProgram.programId, rent: SYSVAR_RENT_PUBKEY,
    }).rpc();
  const deactivateAsset = useCallback(async (asset: Asset) => {
    if (!program || !wallet.publicKey) throw new Error("Not connected");
    const [assetPDA] = getAssetPDA(asset.owner, asset.name);
    const [yieldVaultPDA] = getYieldVaultPDA(assetPDA);
    return await program.methods.deactivateAsset().accounts({
      owner: wallet.publicKey, asset: assetPDA, yieldVault: yieldVaultPDA,
    }).rpc();
  }, [program, wallet.publicKey, getAssetPDA, getYieldVaultPDA]);
    return { tx: tx2, assetPDA };
  }, [program, wallet.publicKey, getAssetPDA, getMintPDA, getVaultPDA]);

  const verifyAsset = useCallback(async (asset: Asset, approved: boolean) => {
    if (!program || !wallet.publicKey) throw new Error("Not connected");
    const [assetPDA] = getAssetPDA(asset.owner, asset.name);
    const [platformPDA] = getPlatformPDA();
    return await program.methods.verifyAsset(approved).accounts({ verifier: wallet.publicKey, platform: platformPDA, asset: assetPDA }).rpc();
  }, [program, wallet.publicKey, getAssetPDA, getPlatformPDA]);

  const buyShares = useCallback(async (asset: Asset, amount: number) => {
    if (!program || !wallet.publicKey) throw new Error("Not connected");
    const [assetPDA] = getAssetPDA(asset.owner, asset.name);
    const [vaultPDA] = getVaultPDA(assetPDA);
    const [holderPDA] = getHolderPDA(assetPDA, wallet.publicKey);
    const buyerATA = await getAssociatedTokenAddress(asset.mint, wallet.publicKey);
    const ataInfo = await connection.getAccountInfo(buyerATA);
    const tx = new web3.Transaction();
    if (!ataInfo) tx.add(createAssociatedTokenAccountInstruction(wallet.publicKey, buyerATA, wallet.publicKey, asset.mint));
    const ix = await program.methods.buyShares(new BN(amount)).accounts({
      buyer: wallet.publicKey, asset: assetPDA, assetOwner: asset.owner, vault: vaultPDA,
      buyerTokenAccount: buyerATA, holder: holderPDA, tokenProgram: TOKEN_PROGRAM_ID, systemProgram: SystemProgram.programId,
    }).instruction();
    tx.add(ix);
    const sig = await wallet.sendTransaction(tx, connection);
    await connection.confirmTransaction(sig, "confirmed");
    return sig;
  }, [program, wallet, connection, getAssetPDA, getVaultPDA, getHolderPDA]);

  const depositYield = useCallback(async (asset: Asset, amountSOL: number) => {
    if (!program || !wallet.publicKey) throw new Error("Not connected");
    const [a] = getAssetPDA(asset.owner, asset.name);
    const [yv] = getYieldVaultPDA(a);
    return await program.methods.depositYield(new BN(amountSOL * LAMPORTS_PER_SOL)).accounts({
      owner: wallet.publicKey, asset: a, yieldVault: yv, systemProgram: SystemProgram.programId,
    }).rpc();
  }, [program, wallet.publicKey, getAssetPDA, getYieldVaultPDA]);

  const claimYield = useCallback(async (asset: Asset) => {
    if (!program || !wallet.publicKey) throw new Error("Not connected");
    const [a] = getAssetPDA(asset.owner, asset.name);
    const [h] = getHolderPDA(a, wallet.publicKey);
    const [yv] = getYieldVaultPDA(a);
    return await program.methods.claimYield().accounts({
      claimer: wallet.publicKey, asset: a, holder: h, yieldVault: yv, systemProgram: SystemProgram.programId,
    }).rpc();
  }, [program, wallet.publicKey, getAssetPDA, getHolderPDA, getYieldVaultPDA]);

  // === MARKET ===

  const createSellOrder = useCallback(async (asset: Asset, amount: number, pricePerShare: number) => {
    if (!program || !wallet.publicKey) throw new Error("Not connected");
    const platform = await fetchPlatform();
    if (!platform) throw new Error("Platform not initialized");
    const [assetPDA] = getAssetPDA(asset.owner, asset.name);
    const [orderPDA] = getOrderPDA(assetPDA, wallet.publicKey, platform.totalOrders);
    const [escrowPDA] = getEscrowPDA(orderPDA);
    const [platformPDA] = getPlatformPDA();
    const sellerATA = await getAssociatedTokenAddress(asset.mint, wallet.publicKey);
    return await program.methods.createSellOrder(new BN(amount), new BN(pricePerShare * LAMPORTS_PER_SOL)).accounts({
      seller: wallet.publicKey, asset: assetPDA, mint: asset.mint, platform: platformPDA,
      order: orderPDA, escrow: escrowPDA, sellerTokenAccount: sellerATA,
      tokenProgram: TOKEN_PROGRAM_ID, systemProgram: SystemProgram.programId, rent: SYSVAR_RENT_PUBKEY,
    }).rpc();
  }, [program, wallet.publicKey, fetchPlatform, getAssetPDA, getOrderPDA, getEscrowPDA, getPlatformPDA]);

  const executeOrder = useCallback(async (order: SellOrder, asset: Asset) => {
    if (!program || !wallet.publicKey) throw new Error("Not connected");
    const [assetPDA] = getAssetPDA(asset.owner, asset.name);
    const [escrowPDA] = getEscrowPDA(order.publicKey);
    const buyerATA = await getAssociatedTokenAddress(order.mint, wallet.publicKey);
    const ataInfo = await connection.getAccountInfo(buyerATA);
    const [buyerHolderPDA] = getHolderPDA(assetPDA, wallet.publicKey);
    const [sellerHolderPDA] = getHolderPDA(assetPDA, order.seller);
    const tx = new web3.Transaction();
    if (!ataInfo) tx.add(createAssociatedTokenAccountInstruction(wallet.publicKey, buyerATA, wallet.publicKey, order.mint));
    const ix = await program.methods.executeOrder().accounts({
      buyer: wallet.publicKey, order: order.publicKey, seller: order.seller, asset: assetPDA,
      escrow: escrowPDA, buyerTokenAccount: buyerATA, buyerHolder: buyerHolderPDA, sellerHolder: sellerHolderPDA,
      tokenProgram: TOKEN_PROGRAM_ID, systemProgram: SystemProgram.programId,
    }).instruction();
    tx.add(ix);
    const sig = await wallet.sendTransaction(tx, connection);
    await connection.confirmTransaction(sig, "confirmed");
    return sig;
  }, [program, wallet, connection, getAssetPDA, getEscrowPDA, getHolderPDA]);

  const cancelOrder = useCallback(async (order: SellOrder) => {
    if (!program || !wallet.publicKey) throw new Error("Not connected");
    const [escrowPDA] = getEscrowPDA(order.publicKey);
    const sellerATA = await getAssociatedTokenAddress(order.mint, wallet.publicKey);
    return await program.methods.cancelOrder().accounts({
      seller: wallet.publicKey, order: order.publicKey, escrow: escrowPDA,
      sellerTokenAccount: sellerATA, tokenProgram: TOKEN_PROGRAM_ID,
    }).rpc();
  }, [program, wallet.publicKey, getEscrowPDA]);

  const fetchAllOrders = useCallback(async (): Promise<SellOrder[]> => {
    if (!program) return [];
    try {
      const accs = await program.account.sellOrder.all();
      return accs.map((a: any) => ({
        publicKey: a.publicKey, seller: a.account.seller, asset: a.account.asset,
        mint: a.account.mint, amount: a.account.amount.toNumber(),
        pricePerShare: a.account.pricePerShare.toNumber(), isActive: a.account.isActive,
        createdAt: a.account.createdAt.toNumber(), bump: a.account.bump, escrowBump: a.account.escrowBump,
      }));
    } catch (e) { console.error("Orders fetch:", e); return []; }
  }, [program]);

  const fetchAllAssets = useCallback(async (): Promise<Asset[]> => {
    if (!program) return [];
    try {
      const accs = await program.account.asset.all();
      return accs.map((a: any) => ({
        publicKey: a.publicKey, owner: a.account.owner, mint: a.account.mint,
        vault: a.account.vault, name: a.account.name, description: a.account.description,
        imageUrl: a.account.imageUrl, totalShares: a.account.totalShares.toNumber(),
        sharesSold: a.account.sharesSold.toNumber(), pricePerShare: a.account.pricePerShare.toNumber(),
        totalYieldDistributed: a.account.totalYieldDistributed.toNumber(),
        isActive: a.account.isActive, createdAt: a.account.createdAt.toNumber(),
        bump: a.account.bump, mintBump: a.account.mintBump, vaultBump: a.account.vaultBump,
        assetType: a.account.assetType, proofDocumentHash: a.account.proofDocumentHash,
        proofDetails: a.account.proofDetails, isVerified: a.account.isVerified,
        verifiedBy: a.account.verifiedBy, verifiedAt: a.account.verifiedAt?.toNumber?.() || 0,
      }));
    } catch (e) { console.error("Fetch:", e); return []; }
  }, [program]);

  const fetchHolder = useCallback(async (assetPDA: PublicKey, owner: PublicKey): Promise<Holder | null> => {
    if (!program) return null;
    try {
      const [h] = getHolderPDA(assetPDA, owner);
      const acc = await program.account.holder.fetch(h);
  const deactivateAsset = useCallback(async (asset: Asset) => {
    if (!program || !wallet.publicKey) throw new Error("Not connected");
    const [assetPDA] = getAssetPDA(asset.owner, asset.name);
    const [yieldVaultPDA] = getYieldVaultPDA(assetPDA);
    return await program.methods.deactivateAsset().accounts({
      owner: wallet.publicKey, asset: assetPDA, yieldVault: yieldVaultPDA,
    }).rpc();
  }, [program, wallet.publicKey, getAssetPDA, getYieldVaultPDA]);
      return { publicKey: h, owner: (acc as any).owner, asset: (acc as any).asset,
        shares: (acc as any).shares.toNumber(), yieldClaimed: (acc as any).yieldClaimed.toNumber(), bump: (acc as any).bump };
    } catch { return null; }
  }, [program, getHolderPDA]);

  const deactivateAsset = useCallback(async (asset: Asset) => {
    if (!program || !wallet.publicKey) throw new Error("Not connected");
    const [assetPDA] = getAssetPDA(asset.owner, asset.name);
    const [yieldVaultPDA] = getYieldVaultPDA(assetPDA);
    return await program.methods.deactivateAsset().accounts({
      owner: wallet.publicKey, asset: assetPDA, yieldVault: yieldVaultPDA,
    }).rpc();
  }, [program, wallet.publicKey, getAssetPDA, getYieldVaultPDA]);
  return {
    program, provider, initPlatform, fetchPlatform, createAsset, verifyAsset,
    buyShares, depositYield, claimYield, fetchAllAssets, fetchHolder,
    createSellOrder, executeOrder, cancelOrder, fetchAllOrders,
    deactivateAsset, getAssetPDA, getYieldVaultPDA, getPlatformPDA,
  };
}

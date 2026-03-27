import { PublicKey } from "@solana/web3.js";

export interface Asset {
  publicKey: PublicKey;
  owner: PublicKey;
  mint: PublicKey;
  vault: PublicKey;
  name: string;
  description: string;
  imageUrl: string;
  totalShares: number;
  sharesSold: number;
  pricePerShare: number;
  totalYieldDistributed: number;
  isActive: boolean;
  createdAt: number;
  bump: number;
  mintBump: number;
  vaultBump: number;
}

export interface Holder {
  publicKey: PublicKey;
  owner: PublicKey;
  asset: PublicKey;
  shares: number;
  yieldClaimed: number;
  bump: number;
}

export interface CreateAssetParams {
  name: string;
  description: string;
  imageUrl: string;
  totalShares: number;
  pricePerShare: number;
}

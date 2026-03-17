import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { ethers } from "ethers";
import { config } from "../config";

export interface AuthPayload {
  userId: string;
  wallet: string;
  role: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthPayload;
    }
  }
}

// Derive deployer address from private key
let DEPLOYER_ADDRESS = "";
try {
  if (config.chain.privateKey) {
    const wallet = new ethers.Wallet(config.chain.privateKey);
    DEPLOYER_ADDRESS = wallet.address.toLowerCase();
    console.log("[auth] Deployer/Admin address:", DEPLOYER_ADDRESS);
  }
} catch {}

/// JWT middleware — extracts and validates Bearer token
export function auth(req: Request, res: Response, next: NextFunction) {
  const token = req.headers.authorization?.replace("Bearer ", "");
  if (!token) return res.status(401).json({ error: "Auth required" });
  try {
    req.user = jwt.verify(token, config.jwtSecret) as AuthPayload;
    next();
  } catch {
    return res.status(401).json({ error: "Invalid token" });
  }
}

/// Admin middleware — checks if wallet is ADMIN role or deployer address
export function adminAuth(req: Request, res: Response, next: NextFunction) {
  const token = req.headers.authorization?.replace("Bearer ", "");
  if (!token) return res.status(401).json({ error: "Auth required" });
  try {
    const payload = jwt.verify(token, config.jwtSecret) as AuthPayload;
    req.user = payload;

    const isDeployer = payload.wallet.toLowerCase() === DEPLOYER_ADDRESS;
    const isAdmin = payload.role === "ADMIN";

    if (!isDeployer && !isAdmin) {
      return res.status(403).json({ error: "Admin access required" });
    }
    next();
  } catch {
    return res.status(401).json({ error: "Invalid token" });
  }
}

export { DEPLOYER_ADDRESS };

/// Generate a signed JWT
export function signJwt(payload: AuthPayload): string {
  return jwt.sign(payload, config.jwtSecret, { expiresIn: "7d" });
}

/// Verify SIWE (Sign In With Ethereum) wallet signature
export function verifySignature(message: string, signature: string, expected: string): boolean {
  try {
    const recovered = ethers.verifyMessage(message, signature);
    return recovered.toLowerCase() === expected.toLowerCase();
  } catch {
    return false;
  }
}
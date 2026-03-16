export const CONTRACTS = {
  vault:  (process.env.NEXT_PUBLIC_VAULT_ADDRESS || "0x454bD015fC99d416b87C432A16247C398D0820f6") as `0x${string}`,
  nft:    (process.env.NEXT_PUBLIC_CREATOR_NFT_ADDRESS || "0x06c4B3A4611AeEB150131B58eBdF978eA5a87758") as `0x${string}`,
  oracle: (process.env.NEXT_PUBLIC_ORACLE_ADDRESS || "0x5f06375b034d14FEaf6Df750678a1e8Fa7545d48") as `0x${string}`,
  pool:   (process.env.NEXT_PUBLIC_LENDING_POOL_ADDRESS || "0x919E1D71064F64528C886A3416799f9A82791952") as `0x${string}`,
  usdc:   (process.env.NEXT_PUBLIC_USDC_ADDRESS || "0x43d07c04925399E9766821d877D20950004F5C50") as `0x${string}`,
};

export const VAULT_ABI = [
  { name:"createLoan", type:"function", stateMutability:"nonpayable",
    inputs:[{name:"tokenId",type:"uint256"},{name:"principal",type:"uint256"},{name:"term",type:"uint256"}],
    outputs:[{name:"",type:"uint256"}] },
  { name:"repay", type:"function", stateMutability:"nonpayable",
    inputs:[{name:"loanId",type:"uint256"},{name:"amount",type:"uint256"}], outputs:[] },
  { name:"protocolStats", type:"function", stateMutability:"view", inputs:[],
    outputs:[{name:"",type:"uint256"},{name:"",type:"uint256"},{name:"",type:"uint256"},{name:"",type:"uint256"}] },
  { name:"getLoan", type:"function", stateMutability:"view",
    inputs:[{name:"id",type:"uint256"}],
    outputs:[{name:"",type:"tuple", components:[
      {name:"id",type:"uint256"},{name:"borrower",type:"address"},{name:"tokenId",type:"uint256"},
      {name:"principal",type:"uint256"},{name:"rate",type:"uint256"},{name:"termMonths",type:"uint256"},
      {name:"totalRepaid",type:"uint256"},{name:"monthlyPayment",type:"uint256"},
      {name:"startTime",type:"uint256"},{name:"lastPaymentTime",type:"uint256"},{name:"status",type:"uint8"}
    ]}] },
] as const;

export const POOL_ABI = [
  { name:"deposit", type:"function", stateMutability:"nonpayable",
    inputs:[{name:"poolId",type:"uint256"},{name:"amount",type:"uint256"}], outputs:[] },
  { name:"withdraw", type:"function", stateMutability:"nonpayable",
    inputs:[{name:"poolId",type:"uint256"},{name:"amount",type:"uint256"}], outputs:[] },
  { name:"claimYield", type:"function", stateMutability:"nonpayable",
    inputs:[{name:"poolId",type:"uint256"}], outputs:[] },
] as const;

export const USDC_ABI = [
  { name:"approve", type:"function", stateMutability:"nonpayable",
    inputs:[{name:"spender",type:"address"},{name:"amount",type:"uint256"}],
    outputs:[{name:"",type:"bool"}] },
  { name:"balanceOf", type:"function", stateMutability:"view",
    inputs:[{name:"account",type:"address"}],
    outputs:[{name:"",type:"uint256"}] },
  { name:"allowance", type:"function", stateMutability:"view",
    inputs:[{name:"owner",type:"address"},{name:"spender",type:"address"}],
    outputs:[{name:"",type:"uint256"}] },
  { name:"mint", type:"function", stateMutability:"nonpayable",
    inputs:[{name:"to",type:"address"},{name:"amount",type:"uint256"}], outputs:[] },
] as const;

export const NFT_ABI = [
  { name:"ownerOf", type:"function", stateMutability:"view",
    inputs:[{name:"id",type:"uint256"}], outputs:[{name:"",type:"address"}] },
  { name:"approve", type:"function", stateMutability:"nonpayable",
    inputs:[{name:"to",type:"address"},{name:"tokenId",type:"uint256"}], outputs:[] },
] as const;
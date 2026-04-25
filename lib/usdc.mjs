import { createPublicClient, createWalletClient, http, parseUnits, formatUnits, encodeFunctionData, isAddress, getAddress } from "viem"
import { base } from "viem/chains"
import { BASE } from "./config.mjs"

const USDC_ABI = [
  {
    type: "function",
    name: "balanceOf",
    stateMutability: "view",
    inputs: [{ name: "owner", type: "address" }],
    outputs: [{ type: "uint256" }],
  },
  {
    type: "function",
    name: "transfer",
    stateMutability: "nonpayable",
    inputs: [
      { name: "to", type: "address" },
      { name: "amount", type: "uint256" },
    ],
    outputs: [{ type: "bool" }],
  },
  {
    type: "function",
    name: "decimals",
    stateMutability: "view",
    inputs: [],
    outputs: [{ type: "uint8" }],
  },
]

export const publicClient = createPublicClient({ chain: base, transport: http(BASE.rpc) })

export async function usdcBalance(address) {
  const raw = await publicClient.readContract({
    address: BASE.usdc,
    abi: USDC_ABI,
    functionName: "balanceOf",
    args: [getAddress(address)],
  })
  return { raw, formatted: formatUnits(raw, 6) }
}

export async function transferUsdc({ account, to, amountUsd }) {
  if (!isAddress(to)) throw new Error(`Invalid recipient address: ${to}`)
  const wallet = createWalletClient({ account, chain: base, transport: http(BASE.rpc) })
  const value = parseUnits(String(amountUsd), 6)
  const data = encodeFunctionData({ abi: USDC_ABI, functionName: "transfer", args: [getAddress(to), value] })
  const hash = await wallet.sendTransaction({ to: BASE.usdc, data })
  const receipt = await publicClient.waitForTransactionReceipt({ hash })
  return { hash, status: receipt.status, blockNumber: receipt.blockNumber.toString() }
}

export { parseUnits, formatUnits }

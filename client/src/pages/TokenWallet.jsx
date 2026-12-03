import { useEffect, useState } from "react";
import { ethers } from "ethers";
import { useWallet } from "../contexts/WalletContext";
import { useTokenContract } from "../contexts/Web3Context";

function TokenWallet() {
  const { account, isConnected } = useWallet();
  const token = useTokenContract();
  const [balance, setBalance] = useState("0");

  useEffect(() => {
    if (isConnected && token && account) {
      loadBalance();
    } else {
      setBalance("0");
    }
  }, [account, isConnected, token]);

  const loadBalance = async () => {
    try {
      const bal = await token.balanceOf(account);
      setBalance(ethers.formatUnits(bal, 18));
    } catch (error) {
      console.error("Failed to load token balance", error);
      setBalance("0");
    }
  };

  return (
    <div className="wallet">
      <h2>Token Wallet</h2>
      <div className="card">
        <h3>{balance} SKILL</h3>
      </div>
    </div>
  );
}

export default TokenWallet;

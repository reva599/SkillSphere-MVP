import { createContext, useContext, useMemo } from "react";
import { ethers } from "ethers";
import { useWallet } from "./WalletContext";
import DAO from "../contracts/DAO.json";
import SkillNFT from "../contracts/SkillNFT.json";
import SkillToken from "../contracts/SkillToken.json";
import Certificate from "../contracts/Certificate.json";
import addresses from "../contracts/addresses.json";

const Web3Context = createContext(null);

const getContractAddress = (primary, fallback) => primary || fallback || ethers.ZeroAddress;

export const Web3Provider = ({ children }) => {
  const wallet = useWallet();

  const contracts = useMemo(() => {
    if (!wallet.signer) return {};

    return {
      nft: new ethers.Contract(getContractAddress(addresses.NFT, addresses.SkillNFT), SkillNFT.abi, wallet.signer),
      token: new ethers.Contract(getContractAddress(addresses.TOKEN, addresses.SkillToken), SkillToken.abi, wallet.signer),
      dao: new ethers.Contract(getContractAddress(addresses.DAO, addresses.DAO), DAO.abi, wallet.signer),
      certificate: new ethers.Contract(
        getContractAddress(addresses.CERTIFICATE, addresses.Certificate),
        Certificate.abi,
        wallet.signer
      ),
    };
  }, [wallet.signer]);

  const value = useMemo(
    () => ({
      account: wallet.account,
      isConnected: wallet.isConnected,
      contracts,
      connectWallet: wallet.connectWallet,
      disconnectWallet: wallet.disconnectWallet,
      error: wallet.error,
      loading: wallet.isConnecting,
    }),
    [contracts, wallet.account, wallet.connectWallet, wallet.disconnectWallet, wallet.error, wallet.isConnected, wallet.isConnecting]
  );

  return <Web3Context.Provider value={value}>{children}</Web3Context.Provider>;
};

export const useWeb3 = () => {
  const context = useContext(Web3Context);
  if (!context) {
    throw new Error("useWeb3 must be used within Web3Provider");
  }
  return context;
};

export const useNFTContract = () => {
  const { contracts } = useWeb3();
  return contracts.nft;
};

export const useTokenContract = () => {
  const { contracts } = useWeb3();
  return contracts.token;
};

export const useCertificateContract = () => {
  const { contracts } = useWeb3();
  return contracts.certificate;
};

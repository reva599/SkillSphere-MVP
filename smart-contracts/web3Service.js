import { ethers } from "ethers";
import SkillNFT from "../contracts/SkillNFT.json";
import SkillToken from "../contracts/SkillToken.json";
import DAO from "../contracts/DAO.json";
import Escrow from "../contracts/Escrow.json";
import Certificate from "../contracts/Certificate.json";

/* Contract addresses from deployment */
const NFT_ADDRESS = "YOUR_NFT_ADDRESS";
const TOKEN_ADDRESS = "YOUR_TOKEN_ADDRESS";
const DAO_ADDRESS = "YOUR_DAO_ADDRESS";
const ESCROW_ADDRESS = "YOUR_ESCROW_ADDRESS";
const CERT_ADDRESS = "YOUR_CERTIFICATE_ADDRESS";

let provider;
let signer;
let readProvider;

export const getReadProvider = () => {
  if (!readProvider) {
    readProvider = new ethers.JsonRpcProvider("http://127.0.0.1:7545");
    readProvider.polling = true;
    readProvider.pollingInterval = 4000;
  }

  return readProvider;
};

export const connectWallet = async () => {
  if (!window.ethereum)
    throw new Error("Install MetaMask");

  await window.ethereum.request({
    method: "eth_requestAccounts",
  });

  getReadProvider();
  provider = new ethers.BrowserProvider(
    window.ethereum
  );

  signer = await provider.getSigner();

  return await signer.getAddress();
};

export const getContracts = async () => {
  if (!signer)
    throw new Error("Connect wallet first");

  return {
    nft: new ethers.Contract(
      NFT_ADDRESS,
      SkillNFT.abi,
      signer
    ),

    token: new ethers.Contract(
      TOKEN_ADDRESS,
      SkillToken.abi,
      signer
    ),

    dao: new ethers.Contract(
      DAO_ADDRESS,
      DAO.abi,
      signer
    ),

    escrow: new ethers.Contract(
      ESCROW_ADDRESS,
      Escrow.abi,
      signer
    ),

    certificate: new ethers.Contract(
      CERT_ADDRESS,
      Certificate.abi,
      signer
    ),
  };
};

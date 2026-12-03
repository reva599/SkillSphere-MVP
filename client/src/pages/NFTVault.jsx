import { useState, useEffect } from "react";
import { useWeb3, useNFTContract } from "../contexts/Web3Context";
import { toast } from "react-toastify";

export default function NFTVault() {
  const { account, isConnected } = useWeb3();
  const nftContract = useNFTContract();
  const [nfts, setNfts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [minting, setMinting] = useState(false);
  const [uri, setUri] = useState("");
  const [filter, setFilter] = useState("all");
  const [sortBy, setSortBy] = useState("newest");

  useEffect(() => {
    if (isConnected && account) {
      loadNFTs();
    }
  }, [isConnected, account]);

  const loadNFTs = async () => {
    if (!nftContract || !account) return;

    try {
      setLoading(true);
      const balance = await nftContract.balanceOf(account);
      const tokenIds = [];

      for (let i = 0; i < balance; i++) {
        const tokenId = await nftContract.tokenOfOwnerByIndex(account, i);
        tokenIds.push(tokenId);
      }

      const nftData = await Promise.all(
        tokenIds.map(async (tokenId) => {
          const tokenURI = await nftContract.tokenURI(tokenId);
          // Fetch metadata from IPFS or API
          const metadata = await fetchMetadata(tokenURI);
          return {
            id: tokenId.toString(),
            ...metadata,
            mintedAt: new Date(), // Would need to track this
          };
        })
      );

      setNfts(nftData);
    } catch (error) {
      console.error("Failed to load NFTs:", error);
      toast.error("Failed to load NFTs");
    } finally {
      setLoading(false);
    }
  };

  const fetchMetadata = async (uri) => {
    try {
      const response = await fetch(uri);
      return await response.json();
    } catch {
      return { name: "Unknown", description: "Metadata unavailable", image: "" };
    }
  };

  const mintNFT = async () => {
    if (!uri.trim()) {
      toast.error("Please enter a token URI");
      return;
    }

    try {
      setMinting(true);
      const tx = await nftContract.mintNFT(account, uri);
      await tx.wait();

      toast.success("NFT minted successfully!");
      setUri("");
      loadNFTs(); // Refresh the list
    } catch (error) {
      console.error("Minting failed:", error);
      toast.error(`Minting failed: ${error.reason || error.message}`);
    } finally {
      setMinting(false);
    }
  };

  const filteredNFTs = nfts
    .filter(nft => filter === "all" || nft.type === filter)
    .sort((a, b) => {
      if (sortBy === "newest") return b.mintedAt - a.mintedAt;
      if (sortBy === "oldest") return a.mintedAt - b.mintedAt;
      return a.name.localeCompare(b.name);
    });

  if (!isConnected) {
    return (
      <div className="nft-vault">
        <h2>NFT Vault</h2>
        <p>Please connect your wallet to view your NFTs</p>
      </div>
    );
  }

  return (
    <div className="nft-vault">
      <div className="vault-header">
        <h2>My NFT Collection</h2>
        <div className="controls">
          <select value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="all">All NFTs</option>
            <option value="skill">Skill Certificates</option>
            <option value="achievement">Achievements</option>
          </select>
          <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
            <option value="newest">Newest First</option>
            <option value="oldest">Oldest First</option>
            <option value="name">Name A-Z</option>
          </select>
        </div>
      </div>

      <div className="mint-section">
        <h3>Mint New NFT</h3>
        <div className="mint-form">
          <input
            type="text"
            placeholder="Enter Token URI (IPFS link)"
            value={uri}
            onChange={(e) => setUri(e.target.value)}
            disabled={minting}
          />
          <button onClick={mintNFT} disabled={minting || !uri.trim()}>
            {minting ? "Minting..." : "Mint NFT"}
          </button>
        </div>
      </div>

      <div className="nft-grid">
        {loading ? (
          <div className="loading">Loading NFTs...</div>
        ) : filteredNFTs.length === 0 ? (
          <div className="empty">No NFTs found</div>
        ) : (
          filteredNFTs.map((nft) => (
            <div key={nft.id} className="nft-card">
              <img src={nft.image} alt={nft.name} />
              <div className="nft-info">
                <h4>{nft.name}</h4>
                <p>{nft.description}</p>
                <span className="token-id">Token ID: {nft.id}</span>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

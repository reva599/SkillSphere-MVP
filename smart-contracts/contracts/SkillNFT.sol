// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "./LocalUtils.sol";

contract SkillNFT is SimpleERC721URIStorage, Ownable, Pausable {
    uint256 private _tokenIds;

    event NFTMinted(address indexed to, uint256 indexed tokenId, string tokenURI);

    constructor()
        SimpleERC721URIStorage("SkillNFT", "SNFT")
        Ownable(msg.sender)
    {}

    function mintNFT(address to, string memory tokenURI)
        public
        onlyOwner
        whenNotPaused
        returns (uint256)
    {
        require(to != address(0), "Cannot mint to zero address");
        require(bytes(tokenURI).length > 0, "TokenURI cannot be empty");

        _tokenIds++;
        uint256 newTokenId = _tokenIds;

        _mint(to, newTokenId);
        _setTokenURI(newTokenId, tokenURI);

        emit NFTMinted(to, newTokenId, tokenURI);

        return newTokenId;
    }

    function pause() external onlyOwner {
        _pause();
    }

    function unpause() external onlyOwner {
        _unpause();
    }
}

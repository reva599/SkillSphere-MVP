// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "./LocalUtils.sol";

contract Certificate is Ownable, Pausable {
    mapping(bytes32 => bool) public certificates;
    mapping(bytes32 => address) public certificateIssuers;
    mapping(bytes32 => uint256) public certificateTimestamps;

    event CertificateStored(bytes32 indexed hash, address indexed issuer, uint256 timestamp);
    event CertificateRevoked(bytes32 indexed hash, address indexed revoker);

    constructor() Ownable(msg.sender) {}

    function storeCertificate(bytes32 hash) public onlyOwner whenNotPaused {
        require(!certificates[hash], "Certificate already exists");

        certificates[hash] = true;
        certificateIssuers[hash] = msg.sender;
        certificateTimestamps[hash] = block.timestamp;

        emit CertificateStored(hash, msg.sender, block.timestamp);
    }

    function verifyCertificate(bytes32 hash) public view returns (bool) {
        return certificates[hash];
    }

    function getCertificateInfo(bytes32 hash) public view returns (
        bool exists,
        address issuer,
        uint256 timestamp
    ) {
        return (
            certificates[hash],
            certificateIssuers[hash],
            certificateTimestamps[hash]
        );
    }

    function revokeCertificate(bytes32 hash) public onlyOwner whenNotPaused {
        require(certificates[hash], "Certificate does not exist");

        certificates[hash] = false;

        emit CertificateRevoked(hash, msg.sender);
    }

    function pause() external onlyOwner {
        _pause();
    }

    function unpause() external onlyOwner {
        _unpause();
    }
}

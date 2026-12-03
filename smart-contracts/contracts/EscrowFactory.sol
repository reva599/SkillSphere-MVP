// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "./Escrow.sol";

contract EscrowFactory {
    address public arbiter;
    address[] public escrows;
    
    event EscrowDeployed(address indexed escrowAddress, uint256 indexed escrowId, address indexed buyer, address seller);
    
    constructor(address _arbiter) {
        arbiter = _arbiter;
    }
    
    function createEscrow(address _seller, string memory _description) external payable returns (address) {
        Escrow newEscrow = new Escrow(arbiter);
        escrows.push(address(newEscrow));
        
        uint256 escrowId = newEscrow.createEscrow{value: msg.value}(_seller, _description);
        
        emit EscrowDeployed(address(newEscrow), escrowId, msg.sender, _seller);
        return address(newEscrow);
    }
    
    function getEscrows() external view returns (address[] memory) {
        return escrows;
    }
    
    function getEscrowCount() external view returns (uint256) {
        return escrows.length;
    }
    
    function setArbiter(address _arbiter) external {
        // In production, add access control
        arbiter = _arbiter;
    }
}
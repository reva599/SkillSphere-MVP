// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "./LocalUtils.sol";

contract Escrow is Ownable, ReentrancyGuard, Pausable {
    enum EscrowState { PENDING, APPROVED, RELEASED, DISPUTED, REFUNDED }

    struct EscrowData {
        address buyer;
        address seller;
        uint256 amount;
        EscrowState state;
        uint256 createdAt;
        uint256 releasedAt;
        string description;
    }

    mapping(uint256 => EscrowData) public escrows;
    uint256 public escrowCount;

    address public arbiter; // For dispute resolution

    event EscrowCreated(uint256 indexed escrowId, address indexed buyer, address indexed seller, uint256 amount);
    event FundsDeposited(uint256 indexed escrowId, uint256 amount);
    event FundsReleased(uint256 indexed escrowId, address indexed to, uint256 amount);
    event FundsRefunded(uint256 indexed escrowId, address indexed to, uint256 amount);
    event DisputeRaised(uint256 indexed escrowId);
    event DisputeResolved(uint256 indexed escrowId, bool buyerWins);

    modifier onlyBuyer(uint256 _escrowId) {
        require(msg.sender == escrows[_escrowId].buyer, "Only buyer can call this");
        _;
    }

    modifier onlySeller(uint256 _escrowId) {
        require(msg.sender == escrows[_escrowId].seller, "Only seller can call this");
        _;
    }

    modifier onlyArbiter() {
        require(msg.sender == arbiter, "Only arbiter can call this");
        _;
    }

    modifier inState(uint256 _escrowId, EscrowState _state) {
        require(escrows[_escrowId].state == _state, "Invalid escrow state");
        _;
    }

    constructor(address _arbiter) Ownable(msg.sender) {
        arbiter = _arbiter;
    }

    function createEscrow(address _seller, string memory _description) external payable whenNotPaused returns (uint256) {
        require(msg.value > 0, "Must deposit funds");
        require(_seller != address(0), "Invalid seller address");

        escrowCount++;

        escrows[escrowCount] = EscrowData({
            buyer: msg.sender,
            seller: _seller,
            amount: msg.value,
            state: EscrowState.PENDING,
            createdAt: block.timestamp,
            releasedAt: 0,
            description: _description
        });

        emit EscrowCreated(escrowCount, msg.sender, _seller, msg.value);
        return escrowCount;
    }

    function approveEscrow(uint256 _escrowId) external onlySeller(_escrowId) inState(_escrowId, EscrowState.PENDING) whenNotPaused {
        escrows[_escrowId].state = EscrowState.APPROVED;
    }

    function releaseFunds(uint256 _escrowId) external onlyBuyer(_escrowId) inState(_escrowId, EscrowState.APPROVED) nonReentrant whenNotPaused {
        EscrowData storage escrow = escrows[_escrowId];

        escrow.state = EscrowState.RELEASED;
        escrow.releasedAt = block.timestamp;

        (bool success, ) = escrow.seller.call{value: escrow.amount}("");
        require(success, "Transfer failed");

        emit FundsReleased(_escrowId, escrow.seller, escrow.amount);
    }

    function raiseDispute(uint256 _escrowId) external inState(_escrowId, EscrowState.APPROVED) whenNotPaused {
        require(msg.sender == escrows[_escrowId].buyer || msg.sender == escrows[_escrowId].seller, "Only parties can dispute");

        escrows[_escrowId].state = EscrowState.DISPUTED;

        emit DisputeRaised(_escrowId);
    }

    function resolveDispute(uint256 _escrowId, bool _buyerWins) external onlyArbiter inState(_escrowId, EscrowState.DISPUTED) nonReentrant whenNotPaused {
        EscrowData storage escrow = escrows[_escrowId];

        address recipient = _buyerWins ? escrow.buyer : escrow.seller;

        escrow.state = EscrowState.RELEASED;
        escrow.releasedAt = block.timestamp;

        (bool success, ) = recipient.call{value: escrow.amount}("");
        require(success, "Transfer failed");

        emit DisputeResolved(_escrowId, _buyerWins);
    }

    function refundFunds(uint256 _escrowId) external onlyArbiter inState(_escrowId, EscrowState.PENDING) nonReentrant whenNotPaused {
        EscrowData storage escrow = escrows[_escrowId];

        escrow.state = EscrowState.REFUNDED;

        (bool success, ) = escrow.buyer.call{value: escrow.amount}("");
        require(success, "Refund failed");

        emit FundsRefunded(_escrowId, escrow.buyer, escrow.amount);
    }

    function getEscrow(uint256 _escrowId) external view returns (
        address buyer,
        address seller,
        uint256 amount,
        EscrowState state,
        uint256 createdAt,
        uint256 releasedAt,
        string memory description
    ) {
        EscrowData memory escrow = escrows[_escrowId];
        return (
            escrow.buyer,
            escrow.seller,
            escrow.amount,
            escrow.state,
            escrow.createdAt,
            escrow.releasedAt,
            escrow.description
        );
    }

    // Admin functions
    function setArbiter(address _arbiter) external onlyOwner {
        arbiter = _arbiter;
    }

    function pause() external onlyOwner {
        _pause();
    }

    function unpause() external onlyOwner {
        _unpause();
    }
}

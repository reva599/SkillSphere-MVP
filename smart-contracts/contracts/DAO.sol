// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "./LocalUtils.sol";

interface ISkillToken {
    function balanceOf(address account) external view returns (uint256);
    function totalSupply() external view returns (uint256);
}

contract DAO is Ownable, ReentrancyGuard, Pausable {
    ISkillToken public skillToken;

    struct Proposal {
        uint256 id;
        address proposer;
        string description;
        uint256 voteCount;
        uint256 yesVotes;
        uint256 noVotes;
        uint256 deadline;
        bool executed;
        mapping(address => bool) hasVoted;
        mapping(address => bool) vote; // true = yes, false = no
    }

    uint256 public proposalCount;
    uint256 public constant VOTING_PERIOD = 7 days;
    uint256 public constant QUORUM_PERCENTAGE = 10; // 10% of total supply
    uint256 public constant EXECUTION_DELAY = 2 days;

    mapping(uint256 => Proposal) public proposals;
    mapping(address => uint256) public votingPower;

    event ProposalCreated(uint256 indexed proposalId, address indexed proposer, string description);
    event VoteCast(uint256 indexed proposalId, address indexed voter, uint256 voteType, uint256 weight);
    event ProposalExecuted(uint256 indexed proposalId);

    modifier onlyTokenHolder() {
        require(skillToken.balanceOf(msg.sender) > 0, "Must hold SkillTokens to participate");
        _;
    }

    constructor(address _skillToken) Ownable(msg.sender) {
        skillToken = ISkillToken(_skillToken);
    }

    function createProposal(string memory _description) external onlyTokenHolder whenNotPaused {
        proposalCount++;

        Proposal storage proposal = proposals[proposalCount];
        proposal.id = proposalCount;
        proposal.proposer = msg.sender;
        proposal.description = _description;
        proposal.deadline = block.timestamp + VOTING_PERIOD;
        proposal.executed = false;

        emit ProposalCreated(proposalCount, msg.sender, _description);
    }

    function vote(uint256 _proposalId, bool _support) external onlyTokenHolder whenNotPaused nonReentrant {
        Proposal storage proposal = proposals[_proposalId];
        require(block.timestamp < proposal.deadline, "Voting period ended");
        require(!proposal.hasVoted[msg.sender], "Already voted");
        require(!proposal.executed, "Proposal already executed");

        uint256 voterBalance = skillToken.balanceOf(msg.sender);
        require(voterBalance > 0, "No voting power");

        proposal.hasVoted[msg.sender] = true;
        proposal.vote[msg.sender] = _support;

        if (_support) {
            proposal.yesVotes += voterBalance;
        } else {
            proposal.noVotes += voterBalance;
        }

        proposal.voteCount += voterBalance;

        emit VoteCast(_proposalId, msg.sender, _support ? 1 : 0, voterBalance);
    }

    function executeProposal(uint256 _proposalId) external whenNotPaused nonReentrant {
        Proposal storage proposal = proposals[_proposalId];
        require(block.timestamp >= proposal.deadline + EXECUTION_DELAY, "Execution delay not met");
        require(!proposal.executed, "Already executed");

        uint256 totalSupply = skillToken.totalSupply();
        uint256 quorumRequired = (totalSupply * QUORUM_PERCENTAGE) / 100;

        require(proposal.voteCount >= quorumRequired, "Quorum not reached");
        require(proposal.yesVotes > proposal.noVotes, "Proposal rejected");

        proposal.executed = true;

        // Execute proposal logic here (extendable)
        _executeProposalLogic(_proposalId);

        emit ProposalExecuted(_proposalId);
    }

    function _executeProposalLogic(uint256 _proposalId) internal virtual {
        // Override in derived contracts for specific execution logic
    }

    function getProposal(uint256 _proposalId) external view returns (
        uint256 id,
        address proposer,
        string memory description,
        uint256 yesVotes,
        uint256 noVotes,
        uint256 deadline,
        bool executed
    ) {
        Proposal storage proposal = proposals[_proposalId];
        return (
            proposal.id,
            proposal.proposer,
            proposal.description,
            proposal.yesVotes,
            proposal.noVotes,
            proposal.deadline,
            proposal.executed
        );
    }

    function hasVoted(uint256 _proposalId, address _voter) external view returns (bool) {
        return proposals[_proposalId].hasVoted[_voter];
    }

    function getVote(uint256 _proposalId, address _voter) external view returns (bool) {
        return proposals[_proposalId].vote[_voter];
    }

    // Admin functions
    function pause() external onlyOwner {
        _pause();
    }

    function unpause() external onlyOwner {
        _unpause();
    }
}

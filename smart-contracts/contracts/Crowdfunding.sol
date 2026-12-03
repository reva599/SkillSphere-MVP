// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "./LocalUtils.sol";

contract Crowdfunding is Ownable, Pausable, ReentrancyGuard {
    struct Campaign {
        address payable owner;
        uint256 goalAmount;
        uint256 raisedAmount;
        address[] contributors;
        bool active;
        bool goalReached;
        bool fundsReleased;
    }

    uint256 public campaignCount;
    mapping(uint256 => Campaign) public campaigns;
    mapping(uint256 => mapping(address => uint256)) public contributions;

    event CampaignCreated(uint256 indexed campaignId, address indexed owner, uint256 goalAmount);
    event ContributionMade(uint256 indexed campaignId, address indexed contributor, uint256 amount);
    event CampaignStopped(uint256 indexed campaignId, address indexed owner);
    event FundsReleased(uint256 indexed campaignId, address indexed owner, uint256 amount);
    event RefundClaimed(uint256 indexed campaignId, address indexed contributor, uint256 amount);

    constructor() Ownable(msg.sender) {}

    function createCampaign(address payable owner, uint256 goalAmount) external whenNotPaused returns (uint256) {
        require(owner != address(0), "Invalid owner");
        require(goalAmount > 0, "Goal must be greater than zero");

        campaignCount += 1;
        campaigns[campaignCount] = Campaign({
            owner: owner,
            goalAmount: goalAmount,
            raisedAmount: 0,
            contributors: new address[](0),
            active: true,
            goalReached: false,
            fundsReleased: false
        });

        emit CampaignCreated(campaignCount, owner, goalAmount);
        return campaignCount;
    }

    function contribute(uint256 campaignId) external payable whenNotPaused nonReentrant {
        Campaign storage campaign = campaigns[campaignId];
        require(campaign.active, "Campaign inactive");
        require(msg.value > 0, "Invalid amount");
        require(!campaign.fundsReleased, "Funds already released");

        if (contributions[campaignId][msg.sender] == 0) {
            campaign.contributors.push(msg.sender);
        }
        contributions[campaignId][msg.sender] += msg.value;
        campaign.raisedAmount += msg.value;
        if (campaign.raisedAmount >= campaign.goalAmount) {
            campaign.goalReached = true;
        }

        emit ContributionMade(campaignId, msg.sender, msg.value);
    }

    function releaseFunds(uint256 campaignId) external nonReentrant {
        Campaign storage campaign = campaigns[campaignId];
        require(msg.sender == campaign.owner || msg.sender == owner(), "Not authorized");
        require(campaign.goalReached, "Goal not reached");
        require(!campaign.fundsReleased, "Already released");

        uint256 amount = campaign.raisedAmount;
        campaign.fundsReleased = true;
        campaign.active = false;

        (bool sent, ) = campaign.owner.call{value: amount}("");
        require(sent, "Transfer failed");

        emit FundsReleased(campaignId, campaign.owner, amount);
    }

    function claimRefund(uint256 campaignId) external nonReentrant {
        Campaign storage campaign = campaigns[campaignId];
        require(!campaign.active, "Campaign still active");
        require(!campaign.goalReached, "Goal reached");
        require(!campaign.fundsReleased, "Funds released");

        uint256 amount = contributions[campaignId][msg.sender];
        require(amount > 0, "No contribution");

        contributions[campaignId][msg.sender] = 0;
        campaign.raisedAmount -= amount;

        (bool sent, ) = payable(msg.sender).call{value: amount}("");
        require(sent, "Refund failed");

        emit RefundClaimed(campaignId, msg.sender, amount);
    }

    function stopCampaign(uint256 campaignId) external {
        Campaign storage campaign = campaigns[campaignId];
        require(msg.sender == campaign.owner || msg.sender == owner(), "Not authorized");
        require(!campaign.fundsReleased, "Funds released");
        campaign.active = false;
        emit CampaignStopped(campaignId, msg.sender);
    }

    function getContributors(uint256 campaignId) external view returns (address[] memory) {
        return campaigns[campaignId].contributors;
    }

    function pause() external onlyOwner {
        _pause();
    }

    function unpause() external onlyOwner {
        _unpause();
    }
}

// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "./LocalUtils.sol";

contract SkillToken is SimpleERC20 {

    constructor() SimpleERC20("SkillToken", "SKT") {
        _mint(msg.sender, 1000000 * 10 ** decimals);
    }
}

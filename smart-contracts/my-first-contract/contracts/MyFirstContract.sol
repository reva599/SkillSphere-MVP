// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

contract MyFirstContract {
    string public message = "Hello Revanth";

    function setMessage(string memory newMessage) public {
        message = newMessage;
    }
}

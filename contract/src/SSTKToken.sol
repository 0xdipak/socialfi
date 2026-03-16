// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

/// @title SSTKToken
/// @notice Governance token. 100M max supply, 30M minted to treasury at deploy.
contract SSTKToken {
    string  public constant name     = "SocialStake Token";
    string  public constant symbol   = "SSTK";
    uint8   public constant decimals = 18;
    uint256 public constant MAX_SUPPLY = 100_000_000e18;

    uint256 public totalSupply;
    address public owner;

    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;

    event Transfer(address indexed from, address indexed to, uint256 value);
    event Approval(address indexed owner, address indexed spender, uint256 value);

    modifier onlyOwner() { require(msg.sender == owner, "!owner"); _; }

    constructor() {
        owner = msg.sender;
        _mint(msg.sender, 30_000_000e18);
    }

    function transfer(address to, uint256 amt) external returns (bool) { return _transfer(msg.sender, to, amt); }

    function approve(address spender, uint256 amt) external returns (bool) {
        allowance[msg.sender][spender] = amt;
        emit Approval(msg.sender, spender, amt);
        return true;
    }

    function transferFrom(address from, address to, uint256 amt) external returns (bool) {
        uint256 a = allowance[from][msg.sender];
        require(a >= amt, "allowance");
        allowance[from][msg.sender] = a - amt;
        return _transfer(from, to, amt);
    }

    function mint(address to, uint256 amt) external onlyOwner {
        require(totalSupply + amt <= MAX_SUPPLY, "cap");
        _mint(to, amt);
    }

    function burn(uint256 amt) external {
        require(balanceOf[msg.sender] >= amt, "bal");
        balanceOf[msg.sender] -= amt;
        totalSupply -= amt;
        emit Transfer(msg.sender, address(0), amt);
    }

    function transferOwnership(address o) external onlyOwner { require(o != address(0)); owner = o; }

    function _mint(address to, uint256 amt) internal { totalSupply += amt; balanceOf[to] += amt; emit Transfer(address(0), to, amt); }

    function _transfer(address from, address to, uint256 amt) internal returns (bool) {
        require(to != address(0), "zero");
        require(balanceOf[from] >= amt, "bal");
        balanceOf[from] -= amt;
        balanceOf[to]   += amt;
        emit Transfer(from, to, amt);
        return true;
    }
}

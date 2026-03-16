// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

/// @title CreatorNFT
/// @notice ERC-721 for verified YouTube creators. One token per channel.
///         Vault locks the token while it backs an active loan.
contract CreatorNFT {
    string public constant name   = "SocialStake Creator";
    string public constant symbol = "ssNFT";

    address public owner;
    address public vault;

    uint256 private _nextId = 1;

    mapping(uint256 => address) private _owners;
    mapping(address => uint256) private _balances;
    mapping(uint256 => address) private _tokenApprovals;
    mapping(address => mapping(address => bool)) private _operatorApprovals;

    struct Meta {
        string  channelId;
        string  channelName;
        uint256 subscribers;
        uint256 mintedAt;
        bool    locked;
    }

    mapping(uint256 => Meta)      public meta;
    mapping(string  => uint256)   public channelToToken;
    mapping(address => uint256[]) internal _ownerTokens;

    event Transfer(address indexed from, address indexed to, uint256 indexed tokenId);
    event Approval(address indexed owner, address indexed approved, uint256 indexed tokenId);
    event ApprovalForAll(address indexed owner, address indexed operator, bool approved);
    event CreatorMinted(uint256 indexed tokenId, address indexed to, string channelId);
    event Locked(uint256 indexed tokenId);
    event Unlocked(uint256 indexed tokenId);

    modifier onlyOwner() { require(msg.sender == owner, "!owner"); _; }
    modifier onlyVault() { require(msg.sender == vault, "!vault"); _; }

    constructor() { owner = msg.sender; }

    function setVault(address v) external onlyOwner { vault = v; }
    function transferOwnership(address o) external onlyOwner { require(o != address(0)); owner = o; }

    /// @notice Mint after YouTube OAuth verification
    function mint(
        address to,
        string calldata channelId,
        string calldata channelName,
        uint256 subscribers
    ) external onlyOwner returns (uint256 tokenId) {
        require(bytes(channelId).length > 0, "empty channel");
        require(channelToToken[channelId] == 0, "already minted");

        tokenId = _nextId++;
        _owners[tokenId] = to;
        _balances[to]++;
        _ownerTokens[to].push(tokenId);

        meta[tokenId] = Meta(channelId, channelName, subscribers, block.timestamp, false);
        channelToToken[channelId] = tokenId;

        emit Transfer(address(0), to, tokenId);
        emit CreatorMinted(tokenId, to, channelId);
    }

    function lock(uint256 id) external onlyVault {
        require(_owners[id] != address(0), "!exists");
        require(!meta[id].locked, "already locked");
        meta[id].locked = true;
        emit Locked(id);
    }

    function unlock(uint256 id) external onlyVault {
        require(meta[id].locked, "!locked");
        meta[id].locked = false;
        emit Unlocked(id);
    }

    // ─── ERC-721 ──────────────────────────────

    function balanceOf(address a) external view returns (uint256) { return _balances[a]; }

    function ownerOf(uint256 id) public view returns (address o) {
        o = _owners[id];
        require(o != address(0), "!exists");
    }

    function approve(address to, uint256 id) external {
        address o = ownerOf(id);
        require(msg.sender == o || _operatorApprovals[o][msg.sender], "!auth");
        _tokenApprovals[id] = to;
        emit Approval(o, to, id);
    }

    function getApproved(uint256 id) external view returns (address) { return _tokenApprovals[id]; }

    function setApprovalForAll(address op, bool ok) external {
        _operatorApprovals[msg.sender][op] = ok;
        emit ApprovalForAll(msg.sender, op, ok);
    }

    function isApprovedForAll(address o, address op) external view returns (bool) {
        return _operatorApprovals[o][op];
    }

    function transferFrom(address from, address to, uint256 id) public {
        require(!meta[id].locked, "locked");
        require(_isApproved(msg.sender, id), "!auth");
        require(ownerOf(id) == from, "!from");
        require(to != address(0), "zero");

        _tokenApprovals[id] = address(0);
        _balances[from]--;
        _balances[to]++;
        _owners[id] = to;
        _ownerTokens[to].push(id);
        emit Transfer(from, to, id);
    }

    function safeTransferFrom(address f, address t, uint256 id) external { transferFrom(f, t, id); }
    function safeTransferFrom(address f, address t, uint256 id, bytes calldata) external { transferFrom(f, t, id); }

    function tokensByOwner(address a) external view returns (uint256[] memory) { return _ownerTokens[a]; }
    function totalSupply() external view returns (uint256) { return _nextId - 1; }
    function supportsInterface(bytes4 iface) external pure returns (bool) {
        return iface == 0x80ac58cd || iface == 0x01ffc9a7;
    }

    function _isApproved(address spender, uint256 id) internal view returns (bool) {
        address o = ownerOf(id);
        return spender == o || _tokenApprovals[id] == spender || _operatorApprovals[o][spender];
    }
}

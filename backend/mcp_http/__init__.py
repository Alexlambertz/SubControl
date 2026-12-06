"""Remote MCP endpoint (Streamable HTTP) so Claude can use SubControl as a custom connector."""

from backend.mcp_http.server import mount_mcp

__all__ = ["mount_mcp"]

async function uploadMetadataToIPFS(metadata) {
  const pinataJwt = process.env.PINATA_JWT;
  const pinataApiKey = process.env.PINATA_API_KEY;
  const pinataSecretApiKey = process.env.PINATA_SECRET_API_KEY;

  if (!pinataJwt && !(pinataApiKey && pinataSecretApiKey)) {
    throw new Error(
      "IPFS upload is not configured. Add PINATA_JWT or PINATA_API_KEY and PINATA_SECRET_API_KEY in server/.env."
    );
  }

  const headers = {
    "Content-Type": "application/json",
  };

  if (pinataJwt) {
    headers.Authorization = `Bearer ${pinataJwt}`;
  } else {
    headers.pinata_api_key = pinataApiKey;
    headers.pinata_secret_api_key = pinataSecretApiKey;
  }

  const response = await fetch("https://api.pinata.cloud/pinning/pinJSONToIPFS", {
    method: "POST",
    headers,
    body: JSON.stringify({
      pinataContent: metadata,
      pinataMetadata: {
        name: metadata?.name || `skillsphere-project-${Date.now()}`,
      },
    }),
  });

  const payload = await response.json().catch(() => ({}));

  if (!response.ok || !payload?.IpfsHash) {
    throw new Error(
      payload?.error?.reason ||
        payload?.message ||
        "IPFS upload failed. Check your Pinata credentials."
    );
  }

  return {
    cid: payload.IpfsHash,
    uri: `ipfs://${payload.IpfsHash}`,
    gatewayUrl: `https://gateway.pinata.cloud/ipfs/${payload.IpfsHash}`,
  };
}

module.exports = {
  uploadMetadataToIPFS,
};

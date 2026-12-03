import API from "./api";

export const uploadProjectMetadataToIPFS = async (data) => {
  const res = await API.post("/ipfs/project-metadata", data);
  return res.data;
};

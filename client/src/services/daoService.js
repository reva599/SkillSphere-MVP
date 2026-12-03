import API from "./api";

export const getProposals = async () => {
  const res = await API.get("/dao");
  return res.data.proposals;
};

export const createProposal = async (data) => {
  const res = await API.post("/dao", data);
  return res.data.proposal;
};

export const voteProposal = async (id, voteData) => {
  const res = await API.post(`/dao/${id}/vote`, voteData);
  return res.data.proposal;
};

import API from "./api";

export const getCampaigns = async () => {
  const res = await API.get("/crowdfunding");
  return res.data.campaigns;
};

export const createCampaign = async (data) => {
  const res = await API.post("/crowdfunding/create", data);
  return res.data.campaign;
};

export const fundProject = async (id, payload) => {
  const body = typeof payload === "object" ? payload : { amount: payload };
  const res = await API.post("/crowdfunding/contribute", { campaignId: id, ...body });
  return res.data.campaign;
};

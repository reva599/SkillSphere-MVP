import API from "./api";

export const adminLogin = async (credentials) => {
  const res = await API.post("/admin/login", credentials);
  return res.data;
};

export const adminRegister = async (payload) => {
  const res = await API.post("/admin/register", payload);
  return res.data;
};

export const getAdminStats = async () => {
  const res = await API.get("/admin/stats");
  return res.data;
};

export const getAdminProjects = async () => {
  const res = await API.get("/admin/projects");
  return res.data.projects;
};

export const updateAdminProjectStatus = async (id, status) => {
  const res = await API.put(`/admin/projects/${id}/status`, { status });
  return res.data.project;
};

export const deleteAdminProject = async (id) => {
  const res = await API.delete(`/admin/projects/${id}`);
  return res.data;
};

export const getAdminUsers = async () => {
  const res = await API.get("/admin/users");
  return res.data.users;
};

export const updateAdminUser = async (id, payload) => {
  const res = await API.put(`/admin/users/${id}`, payload);
  return res.data.user;
};

export const deleteAdminUser = async (id) => {
  const res = await API.delete(`/admin/users/${id}`);
  return res.data;
};

export const getAdminDao = async () => {
  const res = await API.get("/admin/dao");
  return res.data.proposals;
};

export const updateAdminDaoProposal = async (id, payload) => {
  const res = await API.put(`/admin/dao/${id}`, payload);
  return res.data.proposal;
};

export const getAdminFunding = async () => {
  const res = await API.get("/admin/funding");
  return res.data.funding;
};

export const updateAdminFunding = async (id, payload) => {
  const res = await API.put(`/admin/funding/${id}`, payload);
  return res.data.funding;
};

export const getAdminCertificates = async () => {
  const res = await API.get("/admin/certificates");
  return res.data.certificates;
};

export const issueAdminCertificate = async (payload) => {
  const res = await API.post("/admin/certificates", payload);
  return res.data.certificate;
};

export const updateAdminCertificate = async (id, payload) => {
  const res = await API.put(`/admin/certificates/${id}`, payload);
  return res.data.certificate;
};

export const approveAdminCertificate = async (id) => {
  const res = await API.post(`/admin/certificates/approve/${id}`);
  return res.data.certificate;
};

export const rejectAdminCertificate = async (id, reason) => {
  const res = await API.post(`/admin/certificates/reject/${id}`, { reason });
  return res.data.certificate;
};

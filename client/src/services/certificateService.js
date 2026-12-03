import API from "./api";

export const issueCertificate = async (data) => {
  const res = await API.post("/certificates", data);
  return res.data.certificate;
};

export const requestCertificate = async (data) => {
  const res = await API.post("/certificates/request", data);
  return res.data.certificate;
};

export const getUserCertificates = async () => {
  const res = await API.get("/certificates/user");
  return res.data.certificates;
};

export const getUserCertificatesById = async (userId) => {
  const res = await API.get(`/certificates/user/${userId}`);
  return res.data.certificates;
};

export const verifyCertificate = async (hash) => {
  const res = await API.get(`/certificates/verify/${hash}`);
  return res.data;
};

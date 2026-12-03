import API from "./api";

export const createProject = async (data) => {
  if (data instanceof FormData) {
    console.log("[PROJECT API] FormData payload:");
    for (const [key, value] of data.entries()) {
      console.log(
        `  ${key}:`,
        value instanceof File ? `${value.name} (${value.size} bytes)` : value
      );
    }
  }

  try {
    const res = await API.post("/projects", data);
    return res.data;
  } catch (error) {
    console.error("[PROJECT API] Create failed:", {
      status: error.response?.status,
      data: error.response?.data,
      message: error.message,
    });
    throw error;
  }
};

export const getAllProjects = async () => {
  const res = await API.get("/projects");
  return res.data.projects;
};

export const getUserProjects = async () => {
  const res = await API.get("/projects/user");
  return res.data.projects;
};

export const getProjectActivity = async () => {
  const res = await API.get("/projects/activity");
  return res.data.activity;
};

export const getProjectById = async (id) => {
  const res = await API.get(`/projects/${id}`);
  return res.data.project;
};

export const deleteProject = async (id) => {
  const res = await API.delete(`/projects/${id}`);
  return res.data;
};

export const likeProject = async (id) => {
  const res = await API.post(`/projects/${id}/like`);
  return res.data;
};

export const voteProject = async (id, vote) => {
  const res = await API.post(`/projects/${id}/vote`, { vote });
  return res.data;
};

export const fundProject = async (id, amount, txHash) => {
  const res = await API.post(`/projects/${id}/fund`, { amount, txHash });
  return res.data;
};

export const markCertificateMinted = async (id, { txHash, owner }) => {
  const res = await API.post(`/projects/${id}/certificate`, { txHash, owner });
  return res.data;
};

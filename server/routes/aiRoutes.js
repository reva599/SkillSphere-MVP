const express = require("express");
const { generateAssistantResponse, generateIdeaPlan } = require("../controllers/aiController");

const router = express.Router();

router.post("/generate-idea", generateIdeaPlan);
router.post("/generate", generateIdeaPlan);
router.post("/assistant", generateAssistantResponse);
router.post("/proposal", (req, res, next) => {
  req.body.type = "proposal";
  return generateAssistantResponse(req, res, next);
});
router.post("/mentor", (req, res, next) => {
  req.body.type = "mentor";
  return generateAssistantResponse(req, res, next);
});
router.post("/debugging", (req, res, next) => {
  req.body.type = "debugging";
  return generateAssistantResponse(req, res, next);
});
router.post("/certificate-summary", (req, res, next) => {
  req.body.type = "certificate";
  return generateAssistantResponse(req, res, next);
});

module.exports = router;

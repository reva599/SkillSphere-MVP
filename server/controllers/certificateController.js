const Certificate = require('../repositories/certificateRepository');
const Project = require('../repositories/projectRepository');
const User = require('../repositories/userRepository');
const { getIO } = require('../config/socket');

exports.requestCertificate = async (req, res) => {
  try {
    const { projectId, walletAddress } = req.body;
    if (!projectId) return res.status(400).json({ success: false, message: 'projectId is required' });
    const project = await Project.findById(projectId);
    if (!project) return res.status(404).json({ success: false, message: 'Project not found' });
    if (String(project.owner?._id || project.owner) !== String(req.user.id)) {
      return res.status(403).json({ success: false, message: 'You can request certificates only for your own projects' });
    }

    const existing = await Certificate.findExistingRequest(req.user.id, projectId);
    if (existing) return res.status(200).json({ success: true, certificate: existing });

    const user = await User.findById(req.user.id);
    const name = user?.name || req.user.name || 'SkillSphere User';
    const certificate = await Certificate.createRequest({
      user: req.user.id,
      project: projectId,
      userName: name,
      projectTitle: project.title,
      description: project.description,
      walletAddress: walletAddress || project.ownershipWallet || user?.walletAddress || req.user.walletAddress || '',
      recipientEmail: user?.email || req.user.email,
      requestedAt: new Date(),
    });

    getIO()?.emit('certificateRequested', certificate);
    getIO()?.emit('certificateUpdated', certificate);
    return res.status(201).json({ success: true, certificate });
  } catch (error) {
    console.error('Request certificate error:', error);
    return res.status(500).json({ success: false, message: 'Failed to request certificate approval' });
  }
};

exports.getUserCertificates = async (req, res) => {
  try {
    const userId = req.params.userId || req.user.id;
    if (String(userId) !== String(req.user.id) && String(req.user.role).toUpperCase() !== 'ADMIN') {
      return res.status(403).json({ success: false, message: 'You can view only your own certificates' });
    }
    const user = String(userId) === String(req.user.id) ? null : await User.findById(userId);
    const certificates = await Certificate.listForUser({ userId, email: user?.email || req.user.email });
    return res.json({ success: true, count: certificates.length, certificates });
  } catch (error) {
    console.error('Get certificates error:', error);
    return res.status(500).json({ success: false, message: 'Failed to fetch certificates' });
  }
};

exports.downloadCertificate = async (req, res) => res.status(410).json({
  success: false,
  message: 'Certificate PDFs are generated from the styled React certificate preview in the browser.',
});

exports.verifyCertificate = async (req, res) => {
  try {
    const value = req.params.hash || req.params.certificateId;
    const certificate = await Certificate.verify(value);
    if (!certificate || certificate.status !== 'approved') {
      return res.status(404).json({ verified: false, message: 'Certificate not found' });
    }
    return res.json({ verified: true, certificate });
  } catch (error) {
    console.error('Verify certificate error:', error);
    return res.status(500).json({ verified: false, message: 'Verification failed' });
  }
};

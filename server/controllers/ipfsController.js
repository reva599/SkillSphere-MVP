const { uploadMetadataToIPFS } = require('../utils/ipfs');
const { validationResult } = require('express-validator');

exports.uploadProjectMetadata = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        errors: errors.array()
      });
    }

    const {
      title,
      description,
      category,
      technologies,
      githubUrl,
      demoUrl,
      image
    } = req.body;

    const metadata = {
      name: title,
      description,
      image: image || '',
      external_url: demoUrl || githubUrl || '',
      attributes: [
        { trait_type: 'Category', value: category || 'Uncategorized' },
        {
          trait_type: 'Technologies',
          value: Array.isArray(technologies) ? technologies.join(', ') : technologies || '',
        },
        { trait_type: 'GitHub', value: githubUrl || '' },
        { trait_type: 'Demo URL', value: demoUrl || '' },
        { trait_type: 'Creator', value: req.user.id },
        { trait_type: 'Created At', value: new Date().toISOString() },
      ],
    };

    const upload = await uploadMetadataToIPFS(metadata);

    res.status(201).json({
      success: true,
      metadata,
      cid: upload.cid,
      ipfsHash: upload.uri,
      gatewayUrl: upload.gatewayUrl,
    });
  } catch (error) {
    console.error('Upload metadata error:', error);
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to upload metadata to IPFS',
    });
  }
};

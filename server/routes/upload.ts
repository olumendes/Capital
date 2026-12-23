import { RequestHandler } from 'express';
import { handleImageUploadRequest } from '../../shared/upload-image';

export { handleImageUploadRequest } from '../../shared/upload-image';

export const handleImageUpload: RequestHandler = async (req, res) => {
  const workerRequest = new Request(req.protocol + '://' + req.get('host') + req.originalUrl, {
    method: req.method,
    headers: {
      'content-type': req.get('content-type') || 'application/json',
    },
    body: JSON.stringify(req.body),
  });

  const response = await handleImageUploadRequest(workerRequest);
  const payload = await response.json();

  res.status(response.status).json(payload);
};

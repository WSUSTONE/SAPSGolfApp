import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Slider,
  Box,
  Typography,
} from '@mui/material';

type Props = {
  open: boolean;
  file: File | null;
  /** Output square size in pixels. */
  outputSize?: number;
  onCancel: () => void;
  onCropped: (blob: Blob) => void;
};

const FRAME = 300; // on-screen crop square, CSS px

// Dependency-free square photo cropper. Shows the chosen image in a fixed
// square frame; the user drags to pan and uses the slider to zoom, then the
// frame region is drawn to a square canvas and returned as a JPEG blob.
// Purpose-built for round avatars (fixed 1:1 aspect), so it stays small.
const PhotoCropDialog: React.FC<Props> = ({ open, file, outputSize = 512, onCancel, onCropped }) => {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [zoom, setZoom] = useState(1); // multiplier on cover scale, [1, 3]
  const [offset, setOffset] = useState({ x: 0, y: 0 }); // image top-left relative to frame, display px
  const dragRef = useRef<{ startX: number; startY: number; ox: number; oy: number } | null>(null);
  const objectUrlRef = useRef<string | null>(null);

  // Load the file into an Image element whenever it changes.
  useEffect(() => {
    if (!file) {
      setImg(null);
      return;
    }
    const url = URL.createObjectURL(file);
    objectUrlRef.current = url;
    const image = new Image();
    image.onload = () => setImg(image);
    image.src = url;
    return () => {
      URL.revokeObjectURL(url);
      objectUrlRef.current = null;
    };
  }, [file]);

  // Base "cover" scale: natural px → display px so the smaller side fills FRAME.
  const coverScale = img ? FRAME / Math.min(img.naturalWidth, img.naturalHeight) : 1;
  const effScale = coverScale * zoom;
  const dispW = img ? img.naturalWidth * effScale : 0;
  const dispH = img ? img.naturalHeight * effScale : 0;

  // Keep the image covering the frame (offsets clamped so no gaps show).
  const clamp = useCallback(
    (x: number, y: number) => ({
      x: Math.min(0, Math.max(FRAME - dispW, x)),
      y: Math.min(0, Math.max(FRAME - dispH, y)),
    }),
    [dispW, dispH]
  );

  // Re-center whenever the image or zoom changes.
  useEffect(() => {
    if (!img) return;
    setOffset(clamp((FRAME - dispW) / 2, (FRAME - dispH) / 2));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [img, zoom]);

  const onPointerDown = (e: React.PointerEvent) => {
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = { startX: e.clientX, startY: e.clientY, ox: offset.x, oy: offset.y };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    setOffset(clamp(dragRef.current.ox + dx, dragRef.current.oy + dy));
  };
  const onPointerUp = () => {
    dragRef.current = null;
  };

  const handleConfirm = () => {
    if (!img) return;
    // Map the frame region back to source pixels.
    const srcX = -offset.x / effScale;
    const srcY = -offset.y / effScale;
    const srcSize = FRAME / effScale;

    const canvas = document.createElement('canvas');
    canvas.width = outputSize;
    canvas.height = outputSize;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(img, srcX, srcY, srcSize, srcSize, 0, 0, outputSize, outputSize);
    canvas.toBlob(
      (blob) => {
        if (blob) onCropped(blob);
      },
      'image/jpeg',
      0.9
    );
  };

  return (
    <Dialog open={open} onClose={onCancel} maxWidth="xs" fullWidth>
      <DialogTitle>Crop photo</DialogTitle>
      <DialogContent>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
          Drag to reposition, use the slider to zoom. The square is what gets saved.
        </Typography>
        <Box sx={{ display: 'flex', justifyContent: 'center' }}>
          <Box
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            sx={{
              position: 'relative',
              width: FRAME,
              height: FRAME,
              overflow: 'hidden',
              borderRadius: '50%',
              border: '2px solid',
              borderColor: 'primary.main',
              touchAction: 'none',
              cursor: 'grab',
              bgcolor: 'action.hover',
            }}
          >
            {img && (
              <img
                src={img.src}
                alt="crop preview"
                draggable={false}
                style={{
                  position: 'absolute',
                  left: offset.x,
                  top: offset.y,
                  width: dispW,
                  height: dispH,
                  maxWidth: 'none',
                  userSelect: 'none',
                  pointerEvents: 'none',
                }}
              />
            )}
          </Box>
        </Box>
        <Box sx={{ px: 1, mt: 2 }}>
          <Typography variant="caption" color="text.secondary">Zoom</Typography>
          <Slider
            value={zoom}
            min={1}
            max={3}
            step={0.01}
            onChange={(_, v) => setZoom(v as number)}
          />
        </Box>
      </DialogContent>
      <DialogActions>
        <Button onClick={onCancel}>Cancel</Button>
        <Button variant="contained" onClick={handleConfirm} disabled={!img}>
          Save Photo
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default PhotoCropDialog;

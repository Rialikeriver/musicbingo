import React, { useState, useRef, useEffect } from 'react';
import type { Track } from '../../host/index';
import { mediaUrlFor } from '../../host/mediaUrl';
import { attachFileToTrackSession, getSessionMediaUrl } from './sessionMediaUrls';

interface TrackCropperModalProps {
  track: Track;
  onSave: (updatedTrack: Track) => void;
  onClose: () => void;
  error?: string;
}

export const TrackCropperModal: React.FC<TrackCropperModalProps> = ({
  track,
  onSave,
  onClose,
  error,
}) => {
  const [startTime, setStartTime] = useState<number>(track.startTime || 0);
  const [endTime, setEndTime] = useState<number>(track.endTime || track.duration || 30);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playError, setPlayError] = useState('');
  const [localOverrideUrl, setLocalOverrideUrl] = useState<string>('');
  const relinkInputRef = useRef<HTMLInputElement>(null);

  const startRef = useRef(startTime);
  const endRef = useRef(endTime);
  useEffect(() => {
    startRef.current = startTime;
    endRef.current = endTime;
  }, [startTime, endTime]);

  const mediaRef = useRef<HTMLAudioElement | HTMLVideoElement | null>(null);
  const trackBarRef = useRef<HTMLDivElement>(null);
  const isDraggingStart = useRef(false);
  const isDraggingEnd = useRef(false);
  const wasPlayingBeforeDrag = useRef(false);

  const isVideo = track.filePath.toLowerCase().endsWith('.mp4');
  const sessionUrl = getSessionMediaUrl(track);
  const isElectronRuntime =
    typeof window !== 'undefined' &&
    Boolean((window as unknown as { catalogApi?: unknown }).catalogApi);

  const mediaSrc =
    localOverrideUrl ||
    track.previewUrl ||
    sessionUrl ||
    (isElectronRuntime ? mediaUrlFor(track.filePath) : '');

  useEffect(() => {
    setStartTime(track.startTime || 0);
    setEndTime(track.endTime || track.duration || 30);
    setLocalOverrideUrl('');
    setIsPlaying(false);
    setPlayError('');
  }, [track]);

  useEffect(() => {
    if (!mediaSrc) {
      setPlayError(
        'No live audio/video source in this browser session. Click "Link File" below to pick it.'
      );
    } else {
      setPlayError('');
    }
  }, [mediaSrc]);

  const handleRelinkFile = (file: File | undefined) => {
    if (!file) return;
    const url = attachFileToTrackSession(file, track);
    setLocalOverrideUrl(url);
    setPlayError('');
  };

  const handleTimeUpdate = () => {
    if (!mediaRef.current) return;
    if (mediaRef.current.currentTime >= endTime) {
      mediaRef.current.pause();
      mediaRef.current.currentTime = startTime;
      setIsPlaying(false);
    }
  };

  const togglePlay = () => {
    const el = mediaRef.current;
    if (!el) return;

    if (isPlaying) {
      el.pause();
      setIsPlaying(false);
      return;
    }

    if (!mediaSrc) {
      setPlayError(
        'No live audio/video source in this browser session. Click "Link File" below to pick it.'
      );
      return;
    }

    if (el.currentTime < startTime || el.currentTime >= endTime) {
      el.currentTime = startTime;
    }

    el.play()
      .then(() => {
        setIsPlaying(true);
        setPlayError('');
      })
      .catch((err) => {
        console.error('Playback failed:', err);
        setIsPlaying(false);
        setPlayError('Could not play this song. Check that its file is still in its folder.');
      });
  };

  const handleMouseMove = (e: MouseEvent) => {
    if (!trackBarRef.current || (!isDraggingStart.current && !isDraggingEnd.current)) return;
    const rect = trackBarRef.current.getBoundingClientRect();
    const offsetX = Math.max(0, Math.min(e.clientX - rect.left, rect.width));
    const percentage = offsetX / rect.width;
    const calculatedTime = Math.round(percentage * track.duration * 10) / 10;

    if (isDraggingStart.current) {
      if (calculatedTime < endRef.current - 1) {
        setStartTime(calculatedTime);
        if (mediaRef.current && mediaSrc) {
          mediaRef.current.currentTime = calculatedTime;
        }
      }
    } else if (isDraggingEnd.current) {
      if (calculatedTime > startRef.current + 1) {
        setEndTime(calculatedTime);
      }
    }
  };

  const handleMouseUp = () => {
    if ((isDraggingStart.current || isDraggingEnd.current) && mediaRef.current) {
      if (wasPlayingBeforeDrag.current && mediaSrc) {
        mediaRef.current.currentTime = startRef.current;
        mediaRef.current
          .play()
          .then(() => setIsPlaying(true))
          .catch(() => setIsPlaying(false));
      }
    }

    isDraggingStart.current = false;
    isDraggingEnd.current = false;
    window.removeEventListener('mousemove', handleMouseMove);
    window.removeEventListener('mouseup', handleMouseUp);
  };

  const startDragging = (type: 'start' | 'end') => {
    if (mediaRef.current) {
      wasPlayingBeforeDrag.current = !mediaRef.current.paused;
      mediaRef.current.pause();
      setIsPlaying(false);
    }

    if (type === 'start') isDraggingStart.current = true;
    if (type === 'end') isDraggingEnd.current = true;

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
  };

  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const cropProblem =
    startTime < 0
      ? 'Start time cannot be negative.'
      : endTime <= startTime
        ? 'End time must be after start time.'
        : endTime > track.duration
          ? `End time cannot be past the song length (${track.duration}s).`
          : '';

  const messages = [error, cropProblem, playError].filter(Boolean) as string[];

  const startPercent = track.duration ? (startTime / track.duration) * 100 : 0;
  const endPercent = track.duration ? (endTime / track.duration) * 100 : 100;

  return (
    <div style={modalOverlayStyle}>
      <div style={modalContentStyle}>
        <h3 style={{ marginTop: 0, marginBottom: '12px', color: 'var(--text, #e5e7eb)' }}>
          Trim Track: {track.title}
        </h3>

        <input
          ref={relinkInputRef}
          type="file"
          accept="audio/*,video/*,.mp3,.mp4,.wav,.m4a"
          style={{ display: 'none' }}
          onChange={(e) => {
            handleRelinkFile(e.target.files?.[0]);
            e.target.value = '';
          }}
        />

        <div
          style={{
            marginBottom: '12px',
            background: 'var(--bg, #0f1115)',
            border: '1px solid var(--border, #2a2f3a)',
            borderRadius: '8px',
            overflow: 'hidden',
          }}
        >
          {isVideo ? (
            <video
              ref={mediaRef as React.RefObject<HTMLVideoElement>}
              src={mediaSrc || undefined}
              preload="auto"
              style={{ width: '100%', maxHeight: '200px', display: 'block' }}
              onTimeUpdate={handleTimeUpdate}
              onError={() => {
                setIsPlaying(false);
                setPlayError('Could not load this song. Click "Link File" below to select it.');
              }}
            />
          ) : (
            <audio
              ref={mediaRef as React.RefObject<HTMLAudioElement>}
              src={mediaSrc || undefined}
              preload="auto"
              onTimeUpdate={handleTimeUpdate}
              onError={() => {
                setIsPlaying(false);
                setPlayError('Could not load this song. Click "Link File" below to select it.');
              }}
            />
          )}
        </div>

        <div style={{ margin: '18px 0' }}>
          <div className="muted" style={{ marginBottom: '6px', fontSize: '12px' }}>
            Drag handle edges to crop clip duration ({formatTime(endTime - startTime)} selected)
          </div>
          <div
            ref={trackBarRef}
            style={{
              position: 'relative',
              height: '44px',
              backgroundColor: 'var(--bg, #0f1115)',
              border: '1px solid var(--border, #2a2f3a)',
              borderRadius: '8px',
              userSelect: 'none',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                position: 'absolute',
                left: `${startPercent}%`,
                width: `${Math.max(0, endPercent - startPercent)}%`,
                height: '100%',
                background: 'var(--accent-2, #2563eb)',
                opacity: 0.75,
              }}
            />

            <div
              onMouseDown={() => startDragging('start')}
              title="Drag start time"
              style={{
                position: 'absolute',
                left: `calc(${startPercent}% - 6px)`,
                width: '12px',
                height: '100%',
                backgroundColor: 'var(--accent, #22c55e)',
                border: '1px solid var(--panel, #171a21)',
                cursor: 'ew-resize',
                zIndex: 2,
                borderRadius: '6px 0 0 6px',
              }}
            />

            <div
              onMouseDown={() => startDragging('end')}
              title="Drag end time"
              style={{
                position: 'absolute',
                left: `calc(${endPercent}% - 6px)`,
                width: '12px',
                height: '100%',
                backgroundColor: 'var(--accent, #22c55e)',
                border: '1px solid var(--panel, #171a21)',
                cursor: 'ew-resize',
                zIndex: 2,
                borderRadius: '0 6px 6px 0',
              }}
            />
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            gap: '10px',
            flexWrap: 'wrap',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            marginBottom: '16px',
          }}
        >
          <div>
            <label
              className="muted"
              style={{ fontSize: '12px', display: 'block', marginBottom: '4px' }}
            >
              Start Time (s)
            </label>
            <input
              type="number"
              min={0}
              max={Math.max(0, endTime - 1)}
              value={startTime}
              onChange={(e) => setStartTime(Number(e.target.value))}
              style={numberInputStyle}
            />
          </div>

          <div style={{ display: 'flex', gap: '6px' }}>
            <button className="btn" type="button" onClick={togglePlay}>
              {isPlaying ? 'Pause Preview' : 'Play Preview'}
            </button>
            {!mediaSrc && (
              <button
                className="btn green"
                type="button"
                onClick={() => relinkInputRef.current?.click()}
              >
                Link File
              </button>
            )}
          </div>

          <div>
            <label
              className="muted"
              style={{ fontSize: '12px', display: 'block', marginBottom: '4px' }}
            >
              End Time (s)
            </label>
            <input
              type="number"
              min={startTime + 1}
              max={track.duration}
              value={endTime}
              onChange={(e) => setEndTime(Number(e.target.value))}
              style={numberInputStyle}
            />
          </div>
        </div>

        {messages.map((text) => (
          <div key={text} style={{ color: '#f59e0b', fontSize: '13px', marginBottom: '8px' }}>
            {text}
          </div>
        ))}

        <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
          <button className="btn" type="button" onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn green"
            type="button"
            disabled={Boolean(cropProblem)}
            onClick={() =>
              onSave({
                ...track,
                startTime,
                endTime,
                previewUrl: mediaSrc || track.previewUrl,
              })
            }
          >
            Save Crop
          </button>
        </div>
      </div>
    </div>
  );
};

const modalOverlayStyle: React.CSSProperties = {
  position: 'fixed',
  top: 0,
  left: 0,
  right: 0,
  bottom: 0,
  backgroundColor: 'rgba(0, 0, 0, 0.65)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  zIndex: 1000,
};

const modalContentStyle: React.CSSProperties = {
  background: 'var(--panel, #171a21)',
  color: 'var(--text, #e5e7eb)',
  border: '1px solid var(--border, #2a2f3a)',
  padding: '20px',
  borderRadius: '10px',
  width: '460px',
  maxWidth: '90%',
  boxShadow: '0 12px 32px rgba(0, 0, 0, 0.45)',
};

const numberInputStyle: React.CSSProperties = {
  width: '84px',
  padding: '6px 8px',
  borderRadius: '6px',
  border: '1px solid var(--border, #2a2f3a)',
  background: 'var(--bg, #0f1115)',
  color: 'var(--text, #e5e7eb)',
};
import React, { useEffect, useRef, useState } from 'react';
import {
  cueMediaStore,
  type CueAsset,
  type CueKind,
  type CueStoreSnapshot,
} from './cueMediaStore';

interface CueManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface CueSlotProps {
  kind: CueKind;
  title: string;
  subtitle: string;
  asset: CueAsset | null;
  onSelectFile: (kind: CueKind, file: File) => void;
  onClear: (kind: CueKind) => void;
  onPreview: (asset: CueAsset) => void;
}

const CueSlotCard: React.FC<CueSlotProps> = ({
  kind,
  title,
  subtitle,
  asset,
  onSelectFile,
  onClear,
  onPreview,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) onSelectFile(kind, file);
  };

  return (
    <div
      style={{
        background: 'var(--bg, #0f1115)',
        border: '1px solid var(--border, #2a2f3a)',
        borderRadius: '8px',
        padding: '14px',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <strong style={{ fontSize: '15px' }}>{title}</strong>
          <div className="muted" style={{ fontSize: '12px' }}>
            {subtitle}
          </div>
        </div>
        {asset && (
          <button
            type="button"
            className="btn red"
            onClick={() => onClear(kind)}
            style={{ fontSize: '12px', padding: '4px 10px' }}
          >
            Clear
          </button>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="audio/*,video/*,.mp3,.mp4,.wav,.m4a,.ogg"
        style={{ display: 'none' }}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onSelectFile(kind, file);
          e.target.value = '';
        }}
      />

      {/* Audio vs Video mutual exclusion indicator */}
      <div style={{ display: 'flex', gap: '8px' }}>
        <div
          style={{
            flex: 1,
            padding: '8px 10px',
            borderRadius: '6px',
            border:
              asset?.mediaType === 'audio'
                ? '1px solid var(--accent, #22c55e)'
                : '1px solid var(--border, #2a2f3a)',
            opacity: asset?.mediaType === 'video' ? 0.45 : 1,
            background: 'var(--panel, #171a21)',
            fontSize: '12px',
          }}
        >
          <div style={{ fontWeight: 'bold' }}>Audio Slot (MP3/WAV)</div>
          <div className="muted">
            {asset?.mediaType === 'audio'
              ? `Active: ${asset.name}`
              : asset?.mediaType === 'video'
                ? 'Locked (Video active — clear to use Audio)'
                : 'Empty'}
          </div>
        </div>

        <div
          style={{
            flex: 1,
            padding: '8px 10px',
            borderRadius: '6px',
            border:
              asset?.mediaType === 'video'
                ? '1px solid var(--accent-2, #2563eb)'
                : '1px solid var(--border, #2a2f3a)',
            opacity: asset?.mediaType === 'audio' ? 0.45 : 1,
            background: 'var(--panel, #171a21)',
            fontSize: '12px',
          }}
        >
          <div style={{ fontWeight: 'bold' }}>Video Slot (MP4)</div>
          <div className="muted">
            {asset?.mediaType === 'video'
              ? `Active: ${asset.name}`
              : asset?.mediaType === 'audio'
                ? 'Locked (Audio active — clear to use Video)'
                : 'Empty'}
          </div>
        </div>
      </div>

      {/* Drag & drop placeholder */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        style={{
          border: `2px dashed ${isDragging ? 'var(--accent, #22c55e)' : 'var(--border, #2a2f3a)'}`,
          borderRadius: '8px',
          padding: '16px',
          textAlign: 'center',
          background: 'var(--panel, #171a21)',
        }}
      >
        <div style={{ fontSize: '13px', marginBottom: '8px' }}>
          {asset
            ? `Loaded (${asset.mediaType.toUpperCase()}): ${asset.name}`
            : 'Drag & drop ONE .mp3 or .mp4 file here'}
        </div>
        <div style={{ display: 'flex', gap: '8px', justifyContent: 'center' }}>
          <button
            type="button"
            className="btn green"
            onClick={() => inputRef.current?.click()}
            style={{ fontSize: '12px', padding: '6px 12px' }}
          >
            {asset ? 'Replace File' : 'Browse MP3 / MP4'}
          </button>
          {asset && (
            <button
              type="button"
              className="btn"
              onClick={() => onPreview(asset)}
              style={{ fontSize: '12px', padding: '6px 12px' }}
            >
              ▶ Preview
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export const CueManagerModal: React.FC<CueManagerModalProps> = ({ isOpen, onClose }) => {
  const [cues, setCues] = useState<CueStoreSnapshot>(() => cueMediaStore.getSnapshot());
  const [errorMsg, setErrorMsg] = useState('');
  const [previewAsset, setPreviewAsset] = useState<CueAsset | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    return cueMediaStore.subscribe(() => {
      setCues(cueMediaStore.getSnapshot());
    });
  }, []);

  useEffect(() => {
    if (!isOpen) {
      stopPreview();
    }
  }, [isOpen]);

  const stopPreview = () => {
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current.currentTime = 0;
    }
    setPreviewAsset(null);
  };

  if (!isOpen) return null;

  const handleSelectFile = (kind: CueKind, file: File) => {
    stopPreview();
    const saved = cueMediaStore.setCueFromFile(kind, file);
    if (!saved) {
      setErrorMsg('Please choose a valid audio (.mp3, .wav, .m4a) or video (.mp4) file.');
      return;
    }
    setErrorMsg('');
  };

  const handleClear = (kind: CueKind) => {
    stopPreview();
    cueMediaStore.clearCue(kind);
    setErrorMsg('');
  };

  const handlePreview = (asset: CueAsset) => {
    stopPreview();
    setPreviewAsset(asset);
    if (asset.mediaType === 'audio' && previewAudioRef.current) {
      previewAudioRef.current.src = asset.src;
      previewAudioRef.current.currentTime = 0;
      previewAudioRef.current.play().catch(() => {
        setErrorMsg('Could not play preview in browser.');
      });
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.65)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1100,
      }}
    >
      <div
        style={{
          background: 'var(--panel, #171a21)',
          color: 'var(--text, #e5e7eb)',
          border: '1px solid var(--border, #2a2f3a)',
          borderRadius: '10px',
          padding: '20px',
          width: '540px',
          maxWidth: '94vw',
          maxHeight: '90vh',
          overflowY: 'auto',
          display: 'flex',
          flexDirection: 'column',
          gap: '14px',
          boxShadow: '0 14px 36px rgba(0, 0, 0, 0.5)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ margin: 0 }}>Winner &amp; No Bingo Media Cues</h3>
          <button type="button" className="btn" onClick={onClose}>
            Done
          </button>
        </div>

        <p className="muted" style={{ margin: 0, fontSize: '12px' }}>
          Each cue accepts <strong>either</strong> an audio file (.mp3) <strong>or</strong> a video
          file (.mp4)—never both at the same time—so sounds never collide when triggered.
        </p>

        <audio
          ref={previewAudioRef}
          preload="auto"
          style={{ display: 'none' }}
          onEnded={() => setPreviewAsset(null)}
        />

        {previewAsset && (
          <div
            style={{
              background: 'var(--bg, #0f1115)',
              border: '1px solid var(--border, #2a2f3a)',
              borderRadius: '8px',
              padding: '10px',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '12px' }}>Previewing: {previewAsset.name}</span>
              <button
                type="button"
                className="btn red"
                onClick={stopPreview}
                style={{ fontSize: '11px', padding: '3px 8px' }}
              >
                Stop
              </button>
            </div>
            {previewAsset.mediaType === 'video' && (
              <video
                src={previewAsset.src}
                autoPlay
                controls
                onEnded={() => setPreviewAsset(null)}
                style={{ width: '100%', maxHeight: '180px', borderRadius: '6px', background: '#000' }}
              />
            )}
          </div>
        )}

        {errorMsg && (
          <div style={{ color: '#f59e0b', fontSize: '13px' }}>{errorMsg}</div>
        )}

        <CueSlotCard
          kind="winner"
          title="1. We Have A Bingo! (Winner Cue)"
          subtitle="Plays automatically when a winning pattern is verified and you click We Have A Bingo!"
          asset={cues.winner}
          onSelectFile={handleSelectFile}
          onClear={handleClear}
          onPreview={handlePreview}
        />

        <CueSlotCard
          kind="loser"
          title="2. No Bingo (False Claim / Loser Cue)"
          subtitle="Plays automatically when you click No Bingo"
          asset={cues.loser}
          onSelectFile={handleSelectFile}
          onClear={handleClear}
          onPreview={handlePreview}
        />
      </div>
    </div>
  );
};
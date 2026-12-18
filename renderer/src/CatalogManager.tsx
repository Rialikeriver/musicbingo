import React, { useState, useRef, useEffect } from 'react';
import type { Track } from '../../host/index';
import { TrackCropperModal } from './TrackCropperModal';
import { webCatalogApi, namedCatalogStore, type NamedCatalog } from './webCatalogStore';
import { getSessionMediaUrl, setSessionMediaUrl } from './sessionMediaUrls';

export const CatalogManager: React.FC = () => {
  const [tracks, setTracks] = useState<Track[]>([]);
  const [editingTrack, setEditingTrack] = useState<Track | null>(null);
  const [message, setMessage] = useState<string>('');
  const [cropError, setCropError] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const catalog = window.catalogApi ?? webCatalogApi;

  const attachPreviewUrls = (list: Track[]): Track[] =>
    list.map((t) => ({
      ...t,
      previewUrl: getSessionMediaUrl(t) ?? t.previewUrl,
    }));

  const [catalogs, setCatalogs] = useState<NamedCatalog[]>(() => namedCatalogStore.listCatalogs());
  const [activeCatalogId, setActiveCatalogId] = useState<string>(() => namedCatalogStore.getActiveCatalogId());
  const [catalogNameInput, setCatalogNameInput] = useState<string>(() => {
    const current = namedCatalogStore.listCatalogs().find(
      (c) => c.id === namedCatalogStore.getActiveCatalogId()
    );
    return current?.name ?? 'Bingo 1';
  });
  const [newCatalogName, setNewCatalogName] = useState<string>('');

  useEffect(() => {
    const currentCatalog = window.catalogApi ?? webCatalogApi;
    currentCatalog
      .list()
      .then((saved) => setTracks(attachPreviewUrls(saved)))
      .catch(() => setMessage('Could not load the saved catalog.'));
  }, []);

  const getFileDuration = (file: File): Promise<number> => {
    return new Promise((resolve) => {
      const element = document.createElement(file.type.startsWith('video') ? 'video' : 'audio');
      const url = URL.createObjectURL(file);
      element.src = url;
      element.onloadedmetadata = () => {
        resolve(Math.round(element.duration) || 0);
        URL.revokeObjectURL(url);
      };
      element.onerror = () => {
        resolve(0);
        URL.revokeObjectURL(url);
      };
    });
  };

  const handleSelectCatalog = (id: string) => {
    const chosen = namedCatalogStore.setActiveCatalogId(id);
    if (!chosen) return;
    setActiveCatalogId(chosen.id);
    setCatalogNameInput(chosen.name);
    setTracks(attachPreviewUrls(chosen.tracks));
    setMessage(`Switched to "${chosen.name}".`);
  };

  const handleRenameCatalog = () => {
    const trimmed = catalogNameInput.trim();
    if (!trimmed) {
      setMessage('Enter a catalog name before saving.');
      return;
    }
    const updated = namedCatalogStore.renameCatalog(activeCatalogId, trimmed);
    if (!updated) return;
    setCatalogs(namedCatalogStore.listCatalogs());
    setCatalogNameInput(updated.name);
    setMessage(`Renamed catalog to "${updated.name}".`);
  };

  const handleCreateCatalog = () => {
    const trimmed = newCatalogName.trim();
    if (!trimmed) {
      setMessage('Enter a name for the new catalog first.');
      return;
    }
    const created = namedCatalogStore.createCatalog(trimmed);
    setCatalogs(namedCatalogStore.listCatalogs());
    setActiveCatalogId(created.id);
    setCatalogNameInput(created.name);
    setTracks([]);
    setNewCatalogName('');
    setMessage(`Created "${created.name}". Add songs below!`);
  };

  const handleDeleteCatalog = () => {
    const target = catalogs.find((c) => c.id === activeCatalogId);
    const next = namedCatalogStore.deleteCatalog(activeCatalogId);
    const active = next.catalogs.find((c) => c.id === next.activeCatalogId) ?? next.catalogs[0];
    setCatalogs(next.catalogs);
    if (active) {
      setActiveCatalogId(active.id);
      setCatalogNameInput(active.name);
      setTracks(attachPreviewUrls(active.tracks));
      setMessage(
        target
          ? `Deleted "${target.name}". Switched to "${active.name}".`
          : `Switched to "${active.name}".`
      );
    } else {
      setActiveCatalogId('');
      setCatalogNameInput('');
      setTracks([]);
      setMessage(target ? `Deleted "${target.name}".` : 'Catalog deleted.');
    }
  };

  const registerUrlForTrack = (url: string, file: File, track?: Track) => {
    setSessionMediaUrl(file.name, url);
    if (track?.filePath) setSessionMediaUrl(track.filePath, url);
    if (track?.id) setSessionMediaUrl(track.id, url);
    if (track?.artist && track?.title) {
      setSessionMediaUrl(`${track.artist} - ${track.title}`, url);
    }
  };

  const processFiles = async (files: File[]) => {
    const validFiles = files.filter(
      (file) =>
        file.type.startsWith('audio/') ||
        file.type.startsWith('video/') ||
        /\.(mp3|mp4|wav|ogg|m4a)$/i.test(file.name)
    );

    const added: Track[] = [];
    let duplicates = 0;
    let failed = 0;

    for (const file of validFiles) {
      try {
        const duration = await getFileDuration(file);
        const previewUrl = URL.createObjectURL(file);
        setSessionMediaUrl(file.name, previewUrl);

        const filePath = catalog.getFilePath(file);
        setSessionMediaUrl(filePath, previewUrl);

        const saved = await catalog.importFile(filePath, duration);
        if (saved) {
          registerUrlForTrack(previewUrl, file, saved);
          added.push({ ...saved, previewUrl });
        } else {
          setTracks((prev) =>
            prev.map((t) => {
              if (t.filePath.trim().toLowerCase() === filePath.trim().toLowerCase()) {
                registerUrlForTrack(previewUrl, file, t);
                return { ...t, previewUrl };
              }
              return t;
            })
          );
          duplicates += 1;
        }
      } catch {
        failed += 1;
      }
    }

    if (added.length > 0) {
      setTracks((prev) => [...prev, ...added]);
      setCatalogs(namedCatalogStore.listCatalogs());
    }

    const parts: string[] = [];
    if (added.length) parts.push(`${added.length} added`);
    if (duplicates) parts.push(`${duplicates} already in the catalog (preview refreshed)`);
    if (failed) parts.push(`${failed} could not be read`);
    if (parts.length) setMessage(parts.join(', ') + '.');
  };

  const handleFileDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    processFiles(Array.from(e.dataTransfer.files));
  };

  const handleBrowseClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      processFiles(Array.from(e.target.files));
    }
    e.target.value = '';
  };

  const handleSaveCrop = async (updatedTrack: Track) => {
    try {
      const result = await catalog.updateCrop(
        updatedTrack.id,
        updatedTrack.startTime,
        updatedTrack.endTime
      );

      if (!result) {
        setCropError('The host did not save this crop. Check the start and end times.');
        return;
      }

      const hydratedUrl = getSessionMediaUrl(updatedTrack) ?? updatedTrack.previewUrl;
      setTracks((prev) =>
        prev.map((t) =>
          t.id === updatedTrack.id
            ? {
                ...t,
                startTime: result.startTime,
                endTime: result.endTime,
                previewUrl: hydratedUrl ?? t.previewUrl,
              }
            : t
        )
      );
      setCatalogs(namedCatalogStore.listCatalogs());
      setCropError('');
      setEditingTrack(null);
    } catch {
      setCropError('Could not save the crop. Try again.');
    }
  };

  const removeTrack = async (id: string) => {
    try {
      await catalog.remove(id);
    } catch {
      // Keep UI and store synced even if catalog.remove throws
    }

    const currentCatalogs = namedCatalogStore.listCatalogs();
    const currentId = namedCatalogStore.getActiveCatalogId();
    const activeCat = currentCatalogs.find((c) => c.id === currentId);
    if (activeCat) {
      activeCat.tracks = activeCat.tracks.filter((t) => t.id !== id);
      localStorage.setItem(
        'music_bingo_named_catalogs_v1',
        JSON.stringify({ activeCatalogId: currentId, catalogs: currentCatalogs })
      );
    }

    setTracks((prev) => prev.filter((t) => t.id !== id));
    setCatalogs(namedCatalogStore.listCatalogs());
    setMessage('Removed track.');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileInputChange}
        multiple
        accept="audio/*,video/*,.mp3,.mp4,.wav,.m4a"
        style={{ display: 'none' }}
      />

      <div className="panel" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
          <label style={{ fontWeight: 'bold' }}>
            Current Catalog:{' '}
            <select
              value={activeCatalogId}
              onChange={(e) => handleSelectCatalog(e.target.value)}
            >
              {catalogs.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name} ({cat.tracks.length})
                </option>
              ))}
            </select>
          </label>

          <input
            type="text"
            value={catalogNameInput}
            onChange={(e) => setCatalogNameInput(e.target.value)}
            placeholder="Catalog name"
            style={{ padding: '4px 8px' }}
          />
          <button className="btn" type="button" onClick={handleRenameCatalog}>
            Save Name
          </button>
          <button className="btn red" type="button" onClick={handleDeleteCatalog}>
            Delete Catalog
          </button>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
          <input
            type="text"
            value={newCatalogName}
            onChange={(e) => setNewCatalogName(e.target.value)}
            placeholder="New catalog name (e.g. Bingo 2)"
            style={{ padding: '4px 8px' }}
          />
          <button className="btn green" type="button" onClick={handleCreateCatalog}>
            + Create New Catalog
          </button>
        </div>
      </div>

      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={handleFileDrop}
        style={{
          border: '2px dashed var(--border, #2a2f3a)',
          padding: '24px',
          borderRadius: '8px',
          textAlign: 'center',
          background: 'var(--panel, #171a21)',
        }}
      >
        <p style={{ margin: '0 0 12px 0' }}>
          Drag &amp; Drop MP3/MP4 files here, or browse files directly (hold Ctrl/Cmd to select multiple).
        </p>
        <button className="btn green" type="button" onClick={handleBrowseClick}>
          Browse Files
        </button>
      </div>

      {message && <div className="muted">{message}</div>}

      <div className="panel">
        <div className="panel-head" style={{ marginBottom: '8px' }}>
          <h2>Imported Catalog ({tracks.length} tracks)</h2>
        </div>

        {tracks.length === 0 ? (
          <p className="muted">No tracks added to catalog yet.</p>
        ) : (
          <ul className="song-list">
            {tracks.map((track) => (
              <li key={track.id} className="song-row">
                <div>
                  <div className="song-title">{track.title}</div>
                  <div className="song-meta">
                    {track.artist} | Crop: {track.startTime}s - {track.endTime}s | Total: {track.duration}s
                  </div>
                </div>
                <div className="move-btns">
                  <button
                    className="btn"
                    type="button"
                    onClick={() => {
                      setCropError('');
                      setEditingTrack({
                        ...track,
                        previewUrl: getSessionMediaUrl(track) ?? track.previewUrl,
                      });
                    }}
                    style={{ fontSize: '12px', height: 'auto', width: 'auto', padding: '4px 8px' }}
                  >
                    Edit Crop
                  </button>
                  <button className="red" type="button" onClick={() => removeTrack(track.id)}>
                    ×
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {editingTrack && (
        <TrackCropperModal
          track={editingTrack}
          onSave={handleSaveCrop}
          onClose={() => {
            setCropError('');
            setEditingTrack(null);
          }}
          error={cropError}
        />
      )}
    </div>
  );
};
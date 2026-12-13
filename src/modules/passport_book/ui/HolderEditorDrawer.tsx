import { useState, type FormEvent } from 'react';
import {
  PASSPORT_THEMES,
  type HolderProfile,
  type PassportThemeId,
} from '../../../core/models/domain';
import { X, Upload } from 'lucide-react';

interface HolderEditorDrawerProps {
  profile: HolderProfile;
  onSave: (updated: HolderProfile) => void;
  onClose: () => void;
}

export function HolderEditorDrawer({ profile, onSave, onClose }: HolderEditorDrawerProps) {
  const [fullName, setFullName] = useState(profile.fullName);
  const [handle, setHandle] = useState(profile.handle);
  const [homeCity, setHomeCity] = useState(profile.homeCity);
  const [countryCode, setCountryCode] = useState(profile.countryCode);
  const [primaryStack, setPrimaryStack] = useState(profile.primaryStack);
  const [theme, setTheme] = useState<PassportThemeId>(profile.theme);
  const [customAvatarDataUrl, setCustomAvatarDataUrl] = useState<string | undefined>(
    profile.customAvatarDataUrl
  );
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) {
      setError('Holder full name is required.');
      return;
    }
    if (!handle.trim()) {
      setError('Developer handle is required.');
      return;
    }
    const cleanCode = countryCode.trim().toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3) || 'DEV';
    onSave({
      ...profile,
      fullName: fullName.trim(),
      handle: handle.trim().replace(/^@/, ''),
      homeCity: homeCity.trim() || 'Localhost',
      countryCode: cleanCode.padEnd(3, 'X'),
      primaryStack: primaryStack.trim() || 'Full-Stack Engineering',
      theme,
      customAvatarDataUrl,
    });
    onClose();
  };

  const handleAvatarUpload = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please select a valid image file for your portrait.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCustomAvatarDataUrl(reader.result);
        setError(null);
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="holder-editor-title"
      className="fixed inset-0 z-50 flex items-center justify-end bg-black/40 backdrop-blur-[2px]"
    >
      <div className="flex h-full w-full max-w-md flex-col bg-[#F7F4EE] shadow-2xl">
        <div className="flex items-center justify-between border-b border-stone-200 px-6 py-4">
          <h2 id="holder-editor-title" className="font-serif text-xl font-medium text-[#181715]">
            Edit Passport Holder
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close holder editor"
            className="rounded-md p-2 text-stone-500 transition-colors hover:bg-stone-200/70 hover:text-[#181715]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {error && (
            <div
              role="alert"
              className="rounded-md border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800"
            >
              {error}
            </div>
          )}

          <div>
            <label htmlFor="holder-name" className="block text-xs font-medium text-stone-700">
              Full Name
            </label>
            <input
              id="holder-name"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="mt-1.5 w-full rounded-md border border-stone-300 bg-white px-3.5 py-2 text-sm text-[#181715] focus:border-[#1B365D] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="holder-handle" className="block text-xs font-medium text-stone-700">
                Handle
              </label>
              <input
                id="holder-handle"
                type="text"
                value={handle}
                onChange={(e) => setHandle(e.target.value)}
                className="mt-1.5 w-full rounded-md border border-stone-300 bg-white px-3.5 py-2 font-mono text-sm text-[#181715] focus:border-[#1B365D] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="holder-code" className="block text-xs font-medium text-stone-700">
                3-Letter MRZ Code
              </label>
              <input
                id="holder-code"
                type="text"
                maxLength={3}
                value={countryCode}
                onChange={(e) => setCountryCode(e.target.value.toUpperCase())}
                className="mt-1.5 w-full rounded-md border border-stone-300 bg-white px-3.5 py-2 font-mono text-sm uppercase text-[#181715] focus:border-[#1B365D] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="holder-city" className="block text-xs font-medium text-stone-700">
              Home City / Base
            </label>
            <input
              id="holder-city"
              type="text"
              value={homeCity}
              onChange={(e) => setHomeCity(e.target.value)}
              className="mt-1.5 w-full rounded-md border border-stone-300 bg-white px-3.5 py-2 text-sm text-[#181715] focus:border-[#1B365D] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="holder-stack" className="block text-xs font-medium text-stone-700">
              Primary Stack
            </label>
            <input
              id="holder-stack"
              type="text"
              value={primaryStack}
              onChange={(e) => setPrimaryStack(e.target.value)}
              className="mt-1.5 w-full rounded-md border border-stone-300 bg-white px-3.5 py-2 text-sm text-[#181715] focus:border-[#1B365D] focus:outline-none"
            />
          </div>

          <div>
            <span className="block text-xs font-medium text-stone-700">Cover Binding Theme</span>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {(Object.keys(PASSPORT_THEMES) as PassportThemeId[]).map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTheme(id)}
                  className={`rounded-md border px-3 py-2 text-left text-xs font-medium transition-colors ${
                    theme === id
                      ? 'border-[#1B365D] bg-[#1B365D] text-[#F7F4EE]'
                      : 'border-stone-300 bg-white text-stone-700 hover:border-stone-500'
                  }`}
                >
                  {PASSPORT_THEMES[id].label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-stone-700">
              Local Portrait Photo (Stays in Browser)
            </span>
            <div className="mt-2 flex items-center gap-3">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-stone-300 bg-white px-3.5 py-2 text-xs font-medium text-stone-700 hover:border-stone-500">
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Choose Image</span>
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={(e) => handleAvatarUpload(e.target.files?.[0])}
                />
              </label>
              {customAvatarDataUrl && (
                <button
                  type="button"
                  onClick={() => setCustomAvatarDataUrl(undefined)}
                  className="text-xs text-stone-500 underline hover:text-[#181715]"
                >
                  Reset default
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-stone-200 pt-5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-md bg-[#1B365D] px-5 py-2 text-sm font-semibold text-[#F7F4EE] hover:bg-[#122644]"
            >
              Save Credentials
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

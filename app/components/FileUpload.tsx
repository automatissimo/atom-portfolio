"use client";

import { useRef, useState } from "react";

interface Props {
  onFile: (file: File) => void;
  loading: boolean;
}

const VALID_EXT = /\.(xlsx|xls)$/i;

export default function FileUpload({ onFile, loading }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [typeError, setTypeError] = useState(false);

  function submit(file: File | undefined) {
    if (!file) return;
    if (!VALID_EXT.test(file.name)) {
      setTypeError(true);
      return;
    }
    setTypeError(false);
    onFile(file);
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragging(false);
    submit(e.dataTransfer.files?.[0]);
  }

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    submit(e.target.files?.[0]);
  }

  function openPicker() {
    if (!loading) inputRef.current?.click();
  }

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label="Carica un file Excel: trascinalo qui oppure premi Invio per selezionarlo"
      aria-disabled={loading}
      className={`
        border-2 border-dashed rounded-2xl p-10 text-center transition-all cursor-pointer
        focus:outline-none focus-visible:ring-2 focus-visible:ring-yellow-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0a0a1a]
        ${dragging ? "border-yellow-400 bg-yellow-400/10" : "border-gray-600 hover:border-yellow-500 hover:bg-yellow-500/5"}
      `}
      onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
      onClick={openPicker}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          openPicker();
        }
      }}
    >
      <input
        ref={inputRef}
        type="file"
        accept=".xlsx,.xls"
        className="hidden"
        onChange={handleChange}
      />
      {loading ? (
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-yellow-400 border-t-transparent rounded-full animate-spin" />
          <p className="text-gray-400">Caricamento in corso...</p>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-3">
          <div className="text-5xl">📊</div>
          <p className="text-white font-semibold text-lg">
            Trascina il tuo file Excel qui
          </p>
          <p className="text-gray-400 text-sm">oppure clicca per selezionarlo</p>
          <p className="text-gray-600 text-xs mt-2">Formati supportati: .xlsx, .xls</p>
          {typeError && (
            <p role="alert" className="text-red-400 text-xs mt-1">
              Formato non valido. Carica un file .xlsx o .xls.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

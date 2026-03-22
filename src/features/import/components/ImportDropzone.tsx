import { useRef, useState } from 'react'

interface ImportDropzoneProps {
  fileName: string | null
  loading: boolean
  supportedNote: string
  onFileSelected: (file: File) => void
  onReset: () => void
}

export function ImportDropzone({ fileName, loading, supportedNote, onFileSelected, onReset }: ImportDropzoneProps) {
  const [dragging, setDragging] = useState(false)
  const inputRef = useRef<HTMLInputElement | null>(null)

  function handleFiles(fileList: FileList | null) {
    const nextFile = fileList?.[0]

    if (nextFile) {
      onFileSelected(nextFile)
    }
  }

  return (
    <section className="panel-strong p-6">
      <div
        className={[
          'rounded-3xl border border-dashed p-8 text-center transition',
          dragging ? 'border-accent bg-accent/8' : 'border-border-strong bg-black/10',
        ].join(' ')}
        onDragOver={(event) => {
          event.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault()
          setDragging(false)
          handleFiles(event.dataTransfer.files)
        }}
      >
        <p className="text-xs uppercase tracking-[0.22em] text-accent">Step 1</p>
        <h3 className="mt-3 text-2xl font-semibold text-text">Upload order history CSV</h3>
        <p className="mx-auto mt-3 max-w-2xl text-sm leading-6 text-text-muted">{supportedNote}</p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={loading}
            className="rounded-2xl bg-accent px-5 py-3 text-sm font-medium text-black transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? 'Parsing file...' : 'Choose CSV'}
          </button>
          {fileName ? (
            <button
              type="button"
              onClick={onReset}
              className="rounded-2xl border border-border px-5 py-3 text-sm text-text transition hover:border-border-strong hover:bg-white/5"
            >
              Clear file
            </button>
          ) : null}
        </div>

        <input
          ref={inputRef}
          type="file"
          accept=".csv,text/csv"
          className="hidden"
          onChange={(event) => handleFiles(event.target.files)}
        />

        {fileName ? (
          <p className="mt-5 text-sm text-text">Loaded file: <span className="text-accent">{fileName}</span></p>
        ) : (
          <p className="mt-5 text-sm text-text-muted">Drag and drop a CSV here or pick one from disk.</p>
        )}
      </div>
    </section>
  )
}
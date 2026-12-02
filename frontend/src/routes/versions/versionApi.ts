import { api } from '@/lib/api'
import type {
  AnalysisPayload,
  AudioContentType,
  ChangeCategory,
  SignedUpload,
  Version,
  VersionPage,
  PlaybackUrl,
  ReviewDecision,
  VersionSeries,
} from './versionSchema'

export async function createVersion(
  songId: string,
  contentType: AudioContentType,
  sizeBytes: number,
  extras: { label?: string; description?: string; change_category?: ChangeCategory } = {},
) {
  const res = await api.post<{ data: Version; upload: SignedUpload }>(
    `/api/v1/songs/${songId}/versions`,
    { content_type: contentType, size_bytes: sizeBytes, ...extras },
  )
  return res.data
}

export class S3UploadError extends Error {
  status: number

  constructor(status: number) {
    super(`S3 respondió ${status}`)
    this.status = status
  }
}

export class VerifyError extends Error {
  constructor(cause: unknown) {
    super('No se pudo verificar la subida', { cause })
  }
}

export function uploadToS3(
  upload: SignedUpload,
  file: File,
  onProgress: (percent: number) => void,
): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const body = new FormData()
    for (const [name, value] of Object.entries(upload.fields)) body.append(name, value)
    body.append('file', file)

    const xhr = new XMLHttpRequest()

    xhr.upload.addEventListener('progress', (event) => {
      if (event.lengthComputable) onProgress(Math.floor((event.loaded / event.total) * 100))
    })

    xhr.addEventListener('load', () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve(xhr.getResponseHeader('ETag'))
      else reject(new S3UploadError(xhr.status))
    })

    xhr.addEventListener('error', () => reject(new S3UploadError(0)))
    xhr.addEventListener('abort', () => reject(new S3UploadError(0)))

    xhr.open('POST', upload.url)
    xhr.send(body)
    onProgress(0)
  })
}

export async function confirmVersion(
  versionId: string,
  etag: string,
  durationMs: number,
  analysis?: AnalysisPayload,
): Promise<Version> {
  // Sin análisis, la clave no se envía
  const res = await api.post<{ data: Version }>(`/api/v1/versions/${versionId}/confirm`, {
    etag,
    duration_ms: durationMs,
    ...(analysis && { analysis }),
  })

  return res.data.data
}

export async function fetchVersions(songId: string, page: number): Promise<VersionPage> {
  const res = await api.get<VersionPage>(`/api/v1/songs/${songId}/versions`, {
    params: { page },
  })

  return res.data
}

// ponytail: una petición por página; si una canción acumula muchas versiones, conviene una lista sin paginar en el backend.
export async function fetchAllVersions(songId: string): Promise<Version[]> {
  const first = await fetchVersions(songId, 1)
  const versions = [...first.data]

  for (let page = 2; page <= first.meta.last_page; page++) {
    versions.push(...(await fetchVersions(songId, page)).data)
  }

  return versions
}

/** Las series se leen por clave: el orden de las claves del objeto no está garantizado. */
export async function fetchVersionSeries(versionId: string): Promise<VersionSeries> {
  const res = await api.get<{ data: VersionSeries }>(`/api/v1/versions/${versionId}/series`)

  return res.data.data
}

export async function fetchPlaybackUrl(versionId: string): Promise<PlaybackUrl> {
  const res = await api.get<{ data: PlaybackUrl }>(`/api/v1/versions/${versionId}/playback-url`)

  return res.data.data
}

/** TS-92: el artista decide. La respuesta no se usa: el historial se vuelve a pedir. */
export async function reviewVersion(
  versionId: string,
  input: { decision: ReviewDecision; body?: string },
): Promise<void> {
  await api.post(`/api/v1/versions/${versionId}/review`, input)
}

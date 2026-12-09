import { Image, Skeleton, type ImageProps } from '@mantine/core';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { api } from '../api/endpoints';

/** Картинка из /files/{id}: нужен Bearer, поэтому fetch → blob → objectURL (контракт, раздел 5). */
export function AuthImage({ fileId, ...props }: { fileId: string } & ImageProps & { alt?: string }) {
  const { data, isLoading } = useQuery({
    queryKey: ['file', fileId],
    queryFn: () => api.fileBlob(fileId),
    staleTime: Infinity,
  });
  // URL создаётся и отзывается в одном эффекте: в StrictMode эффект запускается дважды,
  // и URL из useMemo оказался бы отозван до показа.
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!data) return;
    const u = URL.createObjectURL(data);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [data]);
  if (isLoading || (data && !url)) return <Skeleton h={props.h ?? 120} w={props.w ?? 160} />;
  return <Image src={url} {...props} />;
}

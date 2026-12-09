import { Image, Skeleton, type ImageProps } from '@mantine/core';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo } from 'react';
import { api } from '../api/endpoints';

/** Картинка из /files/{id}: нужен Bearer, поэтому fetch → blob → objectURL (контракт, раздел 5). */
export function AuthImage({ fileId, ...props }: { fileId: string } & ImageProps & { alt?: string }) {
  const { data, isLoading } = useQuery({
    queryKey: ['file', fileId],
    queryFn: () => api.fileBlob(fileId),
    staleTime: Infinity,
  });
  const url = useMemo(() => (data ? URL.createObjectURL(data) : null), [data]);
  useEffect(() => () => {
    if (url) URL.revokeObjectURL(url);
  }, [url]);
  if (isLoading) return <Skeleton h={props.h ?? 120} w={props.w ?? 160} />;
  return <Image src={url} fallbackSrc="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg'/%3E" {...props} />;
}

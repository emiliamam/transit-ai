import { useInterval } from '@mantine/hooks';
import { useEffect, useState } from 'react';

/** Секунды с момента, когда active стал true (для индикатора долгих запросов до 60 с). */
export function useElapsed(active: boolean) {
  const [s, setS] = useState(0);
  const iv = useInterval(() => setS((x) => x + 1), 1000);
  useEffect(() => {
    if (active) {
      setS(0);
      iv.start();
    } else iv.stop();
    return iv.stop;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);
  return s;
}

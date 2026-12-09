import { useEffect, useState } from 'react';
// One UI clock per mounted page. No REST request or heartbeat fabrication.
export default function useMonitoringClock() {
  const [now,setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

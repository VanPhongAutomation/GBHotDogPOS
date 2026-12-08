import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Maximize2,
  RefreshCw,
  Volume2,
  VolumeX,
  WifiOff,
} from 'lucide-react';
import { BoothCamera } from '../types';
import { getAppMode, getToken } from '../api';

interface Props {
  camera: BoothCamera;
}

export default function CameraPlayer({ camera }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);

  const [status, setStatus] = useState<'connecting' | 'live' | 'error'>('connecting');
  const [errorMsg, setErrorMsg] = useState('');
  const [muted, setMuted] = useState(true);
  const [reconnectTick, setReconnectTick] = useState(0);

  const isDemo = getAppMode() === 'demo';
  const resolvedHost = camera.mediamtx_host
    ? camera.mediamtx_host.replace(/^https?:\/\//i, '').replace(/\/+$/, '')
    : window.location.hostname;

  const iframeUrl = `http://${resolvedHost}:${camera.webrtc_port}/${camera.stream_path}/`;
  const hlsUrl = `http://${resolvedHost}:${camera.hls_port}/${camera.stream_path}/index.m3u8`;

  // Demo Mode: Animated simulated CCTV canvas feed
  useEffect(() => {
    if (!isDemo) return;
    setStatus('live');
    setErrorMsg('');

    let rafId = 0;
    const start = Date.now();

    function draw() {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const w = canvas.width;
      const h = canvas.height;
      const t = (Date.now() - start) / 1000;

      // Subtle warm CCTV background gradient
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, '#18181b');
      grad.addColorStop(0.5, '#272321');
      grad.addColorStop(1, '#141211');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Subtle perspective counter & booth silhouette
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.14)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.72);
      ctx.lineTo(w, h * 0.66);
      ctx.moveTo(w * 0.14, h * 0.25);
      ctx.lineTo(w * 0.86, h * 0.25);
      ctx.lineTo(w * 0.92, h * 0.7);
      ctx.lineTo(w * 0.08, h * 0.7);
      ctx.closePath();
      ctx.stroke();

      // Animated moving glow / steam / activity indicator
      const cx = w * 0.5 + Math.sin(t * 0.8 + camera.id) * 60;
      const cy = h * 0.52 + Math.cos(t * 0.6) * 14;
      const rad = ctx.createRadialGradient(cx, cy, 4, cx, cy, 90);
      rad.addColorStop(0, 'rgba(245, 158, 11, 0.22)');
      rad.addColorStop(1, 'rgba(245, 158, 11, 0)');
      ctx.fillStyle = rad;
      ctx.fillRect(0, 0, w, h);

      // Subtle scanlines
      ctx.fillStyle = 'rgba(255,255,255,0.025)';
      for (let y = 0; y < h; y += 6) {
        ctx.fillRect(0, y, w, 1);
      }

      // Center Demo Badge
      ctx.fillStyle = 'rgba(255,255,255,0.82)';
      ctx.font = 'bold 16px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${camera.booth_name}`, w / 2, h / 2 - 8);
      ctx.fillStyle = 'rgba(251, 191, 36, 0.9)';
      ctx.font = '600 12px monospace';
      ctx.fillText(`MediaMTX WebRTC Demo • /${camera.stream_path}`, w / 2, h / 2 + 14);
      ctx.fillStyle = 'rgba(168, 162, 158, 0.85)';
      ctx.font = '11px sans-serif';
      ctx.fillText('Chế độ Demo mô phỏng luồng trực tiếp (Production dùng MediaMTX thật)', w / 2, h / 2 + 34);

      // Top-left REC blinking dot + Camera name
      const blink = Math.floor(t * 2) % 2 === 0;
      ctx.textAlign = 'left';
      if (blink) {
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(20, 22, 5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 12px monospace';
      ctx.fillText(`REC  CAM-${String(camera.id).padStart(2, '0')}  H.264  SD-CARD`, 32, 26);

      // Bottom-left live clock
      const now = new Date();
      const ts = now.toLocaleString('vi-VN');
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.font = 'bold 12px monospace';
      ctx.fillText(ts, 16, h - 14);

      // Bottom-right FPS / latency
      ctx.textAlign = 'right';
      ctx.fillStyle = '#34d399';
      ctx.fillText('WebRTC ~280ms • 720p', w - 16, h - 14);

      rafId = requestAnimationFrame(draw);
    }

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [isDemo, camera.id, camera.booth_name, camera.stream_path, reconnectTick]);

  // Production Mode: WebRTC WHEP via authenticated Express proxy (/api/cameras/:id/whep)
  useEffect(() => {
    if (isDemo || camera.playback_mode !== 'whep') return;

    let cancelled = false;
    setStatus('connecting');
    setErrorMsg('');

    async function connectWhep() {
      try {
        const pc = new RTCPeerConnection({
          iceServers: [],
        });
        pcRef.current = pc;

        pc.addTransceiver('video', { direction: 'recvonly' });
        pc.addTransceiver('audio', { direction: 'recvonly' });

        pc.ontrack = (evt) => {
          if (videoRef.current && evt.streams[0]) {
            videoRef.current.srcObject = evt.streams[0];
            setStatus('live');
          }
        };

        pc.onconnectionstatechange = () => {
          if (cancelled) return;
          if (pc.connectionState === 'connected') {
            setStatus('live');
          } else if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
            setStatus('error');
            setErrorMsg('Mất kết nối luồng WebRTC từ MediaMTX.');
          }
        };

        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);

        // Wait briefly for ICE gathering (Tailscale/LAN host candidates gather quickly)
        await new Promise<void>((resolve) => {
          if (pc.iceGatheringState === 'complete') return resolve();
          const timer = setTimeout(resolve, 1500);
          pc.onicegatheringstatechange = () => {
            if (pc.iceGatheringState === 'complete') {
              clearTimeout(timer);
              resolve();
            }
          };
        });

        if (cancelled) return;

        const token = getToken();
        const res = await fetch(`/api/cameras/${camera.id}/whep`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/sdp',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: pc.localDescription?.sdp || offer.sdp,
        });

        if (!res.ok) {
          const errJson = await res.json().catch(() => ({}));
          throw new Error(
            errJson.error || `Không kết nối được MediaMTX (HTTP ${res.status}).`
          );
        }

        const answerSdp = await res.text();
        if (cancelled) return;
        await pc.setRemoteDescription({ type: 'answer', sdp: answerSdp });
      } catch (err: any) {
        if (!cancelled) {
          setStatus('error');
          setErrorMsg(err?.message || 'Không kết nối được luồng camera MediaMTX.');
        }
      }
    }

    connectWhep();

    return () => {
      cancelled = true;
      if (pcRef.current) {
        pcRef.current.close();
        pcRef.current = null;
      }
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
    };
  }, [isDemo, camera.id, camera.playback_mode, camera.stream_path, reconnectTick]);

  // Production iframe / HLS status
  useEffect(() => {
    if (isDemo || camera.playback_mode === 'whep') return;
    setStatus('live');
    setErrorMsg('');
  }, [isDemo, camera.playback_mode, reconnectTick]);

  function handleSnapshot() {
    try {
      let dataUrl = '';
      if (isDemo && canvasRef.current) {
        dataUrl = canvasRef.current.toDataURL('image/png');
      } else if (videoRef.current && videoRef.current.videoWidth > 0) {
        const tmp = document.createElement('canvas');
        tmp.width = videoRef.current.videoWidth;
        tmp.height = videoRef.current.videoHeight;
        const ctx = tmp.getContext('2d');
        ctx?.drawImage(videoRef.current, 0, 0);
        dataUrl = tmp.toDataURL('image/png');
      }
      if (!dataUrl) return;
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `${camera.stream_path}-${Date.now()}.png`;
      a.click();
    } catch {
      // ignore
    }
  }

  function handleFullscreen() {
    const el = containerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      el.requestFullscreen?.().catch(() => {});
    }
  }

  return (
    <div
      ref={containerRef}
      className="relative aspect-video w-full overflow-hidden bg-stone-950 select-none group"
    >
      {/* Demo Canvas */}
      {isDemo && (
        <canvas
          ref={canvasRef}
          width={640}
          height={360}
          className="h-full w-full object-cover"
        />
      )}

      {/* Production WHEP WebRTC Video */}
      {!isDemo && camera.playback_mode === 'whep' && (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted={muted}
          className="h-full w-full object-cover bg-black"
        />
      )}

      {/* Production MediaMTX Built-in WebRTC Iframe */}
      {!isDemo && camera.playback_mode === 'iframe' && (
        <iframe
          key={reconnectTick}
          src={iframeUrl}
          title={camera.name}
          className="h-full w-full border-0 bg-black"
          allow="autoplay; fullscreen"
        />
      )}

      {/* Production HLS Video */}
      {!isDemo && camera.playback_mode === 'hls' && (
        <video
          key={reconnectTick}
          ref={videoRef}
          src={hlsUrl}
          autoPlay
          playsInline
          muted={muted}
          controls
          className="h-full w-full object-cover bg-black"
        />
      )}

      {/* Connecting / Error Overlay */}
      {!isDemo && status === 'connecting' && camera.playback_mode === 'whep' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-stone-950/80 text-stone-200 p-4 text-center">
          <RefreshCw className="h-7 w-7 animate-spin text-amber-400 mb-2" />
          <div className="text-xs font-bold">Đang kết nối MediaMTX...</div>
          <div className="text-[11px] text-stone-400 font-mono mt-0.5">/{camera.stream_path}</div>
        </div>
      )}

      {!isDemo && status === 'error' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-stone-950/90 text-stone-200 p-4 text-center">
          <WifiOff className="h-8 w-8 text-red-400 mb-2" />
          <div className="text-xs font-bold text-red-300">Chưa nhận được tín hiệu camera</div>
          <p className="mt-1 max-w-xs text-[11px] text-stone-400 leading-relaxed">{errorMsg}</p>
          <button
            type="button"
            onClick={() => setReconnectTick((t) => t + 1)}
            className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-1.5 text-xs font-bold text-stone-950 hover:bg-amber-400 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Thử kết nối lại
          </button>
        </div>
      )}

      {/* Status Pill (Top-Right) */}
      <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold backdrop-blur-xs ${
            status === 'live'
              ? 'bg-emerald-600/85 text-white'
              : status === 'connecting'
              ? 'bg-amber-500/85 text-stone-950'
              : 'bg-red-600/85 text-white'
          }`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              status === 'live' ? 'bg-white animate-pulse' : 'bg-current'
            }`}
          />
          {status === 'live'
            ? isDemo
              ? 'LIVE (DEMO)'
              : 'LIVE'
            : status === 'connecting'
            ? 'KẾT NỐI...'
            : 'OFFLINE'}
        </span>
      </div>

      {/* Hover / Touch Floating Controls (Bottom-Right) */}
      <div className="absolute bottom-2.5 right-2.5 flex items-center gap-1.5 opacity-95 sm:opacity-0 sm:group-hover:opacity-100 transition">
        {!isDemo && camera.playback_mode !== 'iframe' && (
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            className="rounded-lg bg-black/65 p-1.5 text-white hover:bg-black/85 backdrop-blur-xs cursor-pointer"
            title={muted ? 'Bật tiếng' : 'Tắt tiếng'}
          >
            {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
          </button>
        )}
        {(isDemo || camera.playback_mode !== 'iframe') && (
          <button
            type="button"
            onClick={handleSnapshot}
            className="rounded-lg bg-black/65 p-1.5 text-white hover:bg-black/85 backdrop-blur-xs cursor-pointer"
            title="Chụp ảnh màn hình camera"
          >
            <Camera className="h-3.5 w-3.5" />
          </button>
        )}
        <button
          type="button"
          onClick={() => setReconnectTick((t) => t + 1)}
          className="rounded-lg bg-black/65 p-1.5 text-white hover:bg-black/85 backdrop-blur-xs cursor-pointer"
          title="Kết nối lại luồng"
        >
          <RefreshCw className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={handleFullscreen}
          className="rounded-lg bg-black/65 p-1.5 text-white hover:bg-black/85 backdrop-blur-xs cursor-pointer"
          title="Phóng to toàn màn hình"
        >
          <Maximize2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

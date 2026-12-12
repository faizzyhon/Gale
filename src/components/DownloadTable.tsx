import {
  AppWindow,
  Archive,
  Check,
  ClipboardCopy,
  File,
  FileText,
  Film,
  Image,
  LayoutList,
  Magnet,
  Music,
  Table2,
  ExternalLink,
  FolderOpen,
  Info,
  ListOrdered,
  Pause,
  Play,
  Link2,
  RefreshCw,
  RotateCcw,
  Square,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { canPause, canResume, useDownloadActions } from "../hooks/useDownloadActions";
import { api } from "../services/api";
import { useDownloads } from "../stores/downloads";
import { toastError } from "../stores/toast";
import type { Download } from "../types";
import { bytes, date, eta, extension, speed } from "../utils/format";
import { AnimatePresence, motion } from "framer-motion";
import { ProgressBar } from "./motion";
import { RefreshDialog } from "./dialogs";

const STAGE_LABEL: Record<string, string> = {
  extracting: "Reading video info",
  downloading: "Downloading",
  merging: "Merging audio + video",
  converting: "Converting",
  processing: "Processing",
  verifying: "Verifying",
  metadata: "Getting torrent info",
  checking: "Checking files",
};
const KIND_LABEL: Record<Download["kind"], string> = { http: "", hls: "Video · HLS", dash: "Video · DASH", video: "Video", audio: "Audio", torrent: "Torrent" };

const STATUS_LABEL: Record<Download["status"], string> = {
  queued: "Queued",
  probing: "Connecting",
  downloading: "Downloading",
  paused: "Paused",
  completed: "Completed",
  failed: "Failed",
  cancelled: "Cancelled",
  scheduled: "Scheduled",
};

interface Props {
  rows: Download[];
  onProperties: (d: Download) => void;
  onRemove: (d: Download) => void;
}

export function DownloadTable({ rows, onProperties, onRemove }: Props) {
  const live = useDownloads((s) => s.live);
  const act = useDownloadActions();
  const [selected, setSelected] = useState<number | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; d: Download } | null>(null);
  const [refreshing, setRefreshing] = useState<Download | null>(null);
  const closeRefresh = useCallback(() => setRefreshing(null), []);
  const sel = rows.find((r) => r.id === selected) ?? null;
  const [table, setTable] = useState(() => {
    try {
      return localStorage.getItem("gale.listView") === "table";
    } catch {
      return false;
    }
  });
  const toggleView = () => {
    setTable(!table);
    try {
      localStorage.setItem("gale.listView", table ? "list" : "table");
    } catch {
      /* the choice just isn't remembered */
    }
  };
  const rowProps = (d: Download) => ({
    onClick: () => setSelected(d.id),
    onDoubleClick: () => (d.status === "completed" ? act.open(d) : onProperties(d)),
    onContextMenu: (e: React.MouseEvent) => {
      e.preventDefault();
      setSelected(d.id);
      setMenu({ x: e.clientX, y: e.clientY, d });
    },
    "aria-selected": d.id === selected,
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!sel || (e.target as HTMLElement).tagName === "INPUT") return;
      if (e.key === "Delete") onRemove(sel);
      if (e.key === "Enter") sel.status === "completed" ? act.open(sel) : onProperties(sel);
      if (e.key === " ") {
        e.preventDefault();
        canPause(sel) ? act.pause(sel) : canResume(sel) && act.resume(sel);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sel, act, onProperties, onRemove]);

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-11 shrink-0 items-center gap-1 px-3">
        <RowAction icon={Play} label="Resume" disabled={!sel || !canResume(sel)} onClick={() => sel && act.resume(sel)} />
        <RowAction icon={Pause} label="Pause" disabled={!sel || !canPause(sel)} onClick={() => sel && act.pause(sel)} />
        <RowAction icon={Square} label="Cancel" disabled={!sel || sel.status === "completed" || sel.status === "cancelled"} onClick={() => sel && act.cancel(sel)} />
        <RowAction icon={RotateCcw} label="Restart" disabled={!sel} onClick={() => sel && act.restart(sel)} />
        <RowAction icon={Trash2} label="Remove" disabled={!sel} onClick={() => sel && onRemove(sel)} />
        <div className="mx-1 h-5 w-px bg-line" />
        <RowAction icon={ExternalLink} label="Open" disabled={sel?.status !== "completed"} onClick={() => sel && act.open(sel)} />
        <RowAction icon={FolderOpen} label="Show in folder" disabled={!sel} onClick={() => sel && act.reveal(sel)} />
        <RowAction icon={Info} label="Properties" disabled={!sel} onClick={() => sel && onProperties(sel)} />
        <div className="flex-1" />
        <RowAction icon={table ? LayoutList : Table2} label={table ? "Simple list" : "Detailed table"} onClick={toggleView} />
      </div>

      <div className="min-h-0 flex-1 overflow-auto">
        {rows.length === 0 ? (
          <motion.div
            className="flex h-full flex-col items-center justify-center gap-2 text-fg-3"
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.25, ease: "easeOut" }}
          >
            <p className="text-[14px] text-fg-2">Nothing here yet</p>
            <p className="max-w-sm text-center text-[12px]">Press Ctrl+V to paste a link: a file, a video page (YouTube, Instagram, TikTok and more) or a magnet link.</p>
          </motion.div>
        ) : !table ? (
          <ul className="text-[13px]">
            <AnimatePresence initial={false}>
              {rows.map((d) => {
                const l = live[d.id];
                const frac = d.totalBytes ? d.downloadedBytes / d.totalBytes : d.status === "completed" ? 1 : null;
                const done = d.status === "completed";
                return (
                  <motion.li
                    layout="position"
                    key={d.id}
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, x: 12, transition: { duration: 0.15 } }}
                    transition={{ duration: 0.2, ease: "easeOut" }}
                    {...rowProps(d)}
                    className={`group flex h-16 cursor-default items-center gap-3 border-b border-line px-4 transition-colors ${d.id === selected ? "bg-accent/10" : "hover:bg-hover"}`}
                  >
                    <KindIcon d={d} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium" title={d.fileName}>
                        {d.fileName}
                      </div>
                      {!done && (
                        <div className="mt-1.5 max-w-[520px]">
                          <ProgressBar value={frac} status={d.status} height={3} />
                        </div>
                      )}
                      <div className={`tabular mt-1 truncate text-[12px] ${d.status === "failed" ? "text-bad" : "text-fg-2"}`} title={d.errorMessage ?? undefined}>
                        {meta(d, l)}
                      </div>
                    </div>
                    <div className="flex w-32 shrink-0 items-center justify-end gap-1">
                      {canPause(d) && <IconBtn icon={Pause} label="Pause" onClick={() => act.pause(d)} />}
                      {canResume(d) && <IconBtn icon={Play} label="Resume" onClick={() => act.resume(d)} />}
                      {done && <IconBtn icon={FolderOpen} label="Show in folder" onClick={() => act.reveal(d)} />}
                      <AnimatePresence mode="wait" initial={false}>
                        <motion.span
                          key={done ? "done" : "pct"}
                          className="tabular w-11 text-right text-[12px] text-fg-2"
                          initial={{ opacity: 0, scale: 0.6 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0 }}
                          transition={{ type: "spring", stiffness: 420, damping: 22 }}
                        >
                          {done ? <Check size={16} className="ml-auto text-ok" aria-label="Completed" /> : frac != null ? `${Math.floor(frac * 100)}%` : ""}
                        </motion.span>
                      </AnimatePresence>
                    </div>
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>
        ) : (
          <table className="w-full min-w-[1180px] border-collapse text-left">
            <thead className="sticky top-0 z-10 bg-app text-[12px] text-fg-2">
              <tr className="border-b border-line">
                {["Name", "Type", "Progress", "Downloaded", "Size", "Speed", "Time left", "Conn.", "Status", "Added", "Save location"].map((h) => (
                  <th key={h} className="h-8 px-3 font-normal whitespace-nowrap">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <AnimatePresence initial={false}>
              {rows.map((d) => {
                const l = live[d.id];
                const frac = d.totalBytes ? d.downloadedBytes / d.totalBytes : d.status === "completed" ? 1 : null;
                const isSel = d.id === selected;
                return (
                  <motion.tr
                    layout="position"
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, x: 12, transition: { duration: 0.15 } }}
                    transition={{ duration: 0.2, ease: "easeOut" }}
                    key={d.id}
                    {...rowProps(d)}
                    className={`h-10 border-b border-line text-[13px] ${isSel ? "bg-accent/10" : "hover:bg-hover"}`}
                  >
                    <td className="max-w-[300px] truncate px-3" title={d.fileName}>
                      {d.fileName}
                    </td>
                    <td className="px-3 whitespace-nowrap text-fg-2">{d.kind === "http" ? extension(d.fileName) : KIND_LABEL[d.kind]}</td>
                    <td className="w-[160px] px-3">
                      <div className="flex items-center gap-2">
                        {/* fixed width: auto table layout squeezes a %-width bar to nothing */}
                        <div className="w-24 shrink-0">
                          <ProgressBar value={frac} status={d.status} />
                        </div>
                        <span className="tabular w-10 text-right text-[12px] text-fg-2">{frac != null ? `${Math.floor(frac * 100)}%` : ""}</span>
                      </div>
                    </td>
                    <td className="tabular px-3 whitespace-nowrap text-fg-2">{bytes(d.downloadedBytes)}</td>
                    <td className="tabular px-3 whitespace-nowrap text-fg-2">{bytes(d.totalBytes)}</td>
                    <td className="tabular px-3 whitespace-nowrap">{d.status === "downloading" ? speed(l?.bytesPerSec) : "—"}</td>
                    <td className="tabular px-3 whitespace-nowrap text-fg-2">
                      {d.status === "downloading" ? eta(d.totalBytes != null ? d.totalBytes - d.downloadedBytes : null, l?.bytesPerSec) : "—"}
                    </td>
                    <td className="tabular px-3 text-fg-2">{d.kind === "torrent" && d.status === "downloading" ? (l?.activeConnections ?? 0) : d.kind !== "http" ? "—" : d.status === "downloading" ? `${l?.activeConnections ?? 0}/${d.connections}` : d.connections}</td>
                    <td className="px-3 whitespace-nowrap">
                      <span className={d.status === "failed" ? "text-bad" : d.status === "completed" ? "text-ok" : ""} title={d.errorMessage ?? undefined}>
                        {statusText(d, l)}
                      </span>
                    </td>
                    <td className="px-3 whitespace-nowrap text-fg-2">{date(d.createdAt)}</td>
                    <td className="max-w-[240px] truncate px-3 text-fg-2" title={d.saveDir}>
                      {d.saveDir}
                    </td>
                  </motion.tr>
                );
              })}
              </AnimatePresence>
            </tbody>
          </table>
        )}
      </div>

      {menu && <ContextMenu {...menu} onClose={() => setMenu(null)} onProperties={onProperties} onRemove={onRemove} onRefresh={setRefreshing} />}
      <RefreshDialog download={refreshing} onClose={closeRefresh} />
    </div>
  );
}

function statusText(d: Download, l: { stage?: string | null; activeConnections?: number } | undefined) {
  if (d.status === "downloading" && l?.stage) return STAGE_LABEL[l.stage] ?? STATUS_LABEL.downloading;
  // All bytes on disk but not yet marked complete = size/checksum check + rename in progress
  if (d.status === "downloading" && d.kind === "http" && d.totalBytes != null && d.downloadedBytes >= d.totalBytes && !l?.activeConnections) return "Verifying";
  return STATUS_LABEL[d.status];
}

/** One line under the name: what is happening, in plain words. */
function meta(d: Download, l: { bytesPerSec: number; stage?: string | null; activeConnections?: number } | undefined) {
  const kind = d.kind === "http" ? "" : KIND_LABEL[d.kind];
  const of = d.totalBytes ? `${bytes(d.downloadedBytes)} of ${bytes(d.totalBytes)}` : bytes(d.downloadedBytes);
  switch (d.status) {
    case "completed":
      return [kind, bytes(d.totalBytes ?? d.downloadedBytes), date(d.completedAt)].filter(Boolean).join(" · ");
    case "failed":
      return d.errorMessage ?? "Failed";
    case "downloading": {
      const left = d.totalBytes != null ? eta(d.totalBytes - d.downloadedBytes, l?.bytesPerSec) : "";
      return [statusText(d, l), of, speed(l?.bytesPerSec), left && left !== "—" ? `${left} left` : ""].filter((x) => x && x !== "—").join(" · ");
    }
    default:
      return [statusText(d, l), d.downloadedBytes ? of : "", kind].filter(Boolean).join(" · ");
  }
}

const EXT_ICON: [RegExp, LucideIcon][] = [
  [/^(mp4|mkv|webm|avi|mov|wmv|flv|m4v|ts)$/, Film],
  [/^(mp3|m4a|flac|wav|ogg|opus|aac|wma)$/, Music],
  [/^(zip|rar|7z|tar|gz|xz|bz2|zst|iso)$/, Archive],
  [/^(exe|msi|msix|appx|dmg|pkg|deb|rpm|apk|appimage)$/, AppWindow],
  [/^(pdf|docx?|xlsx?|pptx?|txt|epub|csv|odt)$/, FileText],
  [/^(jpe?g|png|gif|webp|svg|bmp|heic|avif)$/, Image],
];

function KindIcon({ d }: { d: Download }) {
  const ext = d.fileName.split(".").pop()?.toLowerCase() ?? "";
  const Icon =
    d.kind === "torrent" ? Magnet : d.kind === "audio" ? Music : d.kind !== "http" ? Film : (EXT_ICON.find(([re]) => re.test(ext))?.[1] ?? File);
  const tone = d.status === "failed" ? "text-bad bg-bad/10" : d.status === "completed" ? "text-ok bg-ok/10" : "text-accent bg-accent/10";
  return (
    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-ctl)] transition-colors duration-300 ${tone}`}>
      <Icon size={17} strokeWidth={1.75} aria-hidden />
    </span>
  );
}

function IconBtn({ icon: Icon, label, onClick }: { icon: LucideIcon; label: string; onClick: () => void }) {
  return (
    <button
      title={label}
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className="flex h-7 w-7 items-center justify-center rounded-[var(--radius-ctl)] text-fg-2 opacity-0 transition-opacity group-hover:opacity-100 group-aria-selected:opacity-100 hover:bg-hover hover:text-fg focus-visible:opacity-100"
    >
      <Icon size={15} strokeWidth={1.75} />
    </button>
  );
}

function RowAction({ icon: Icon, label, disabled, onClick }: { icon: LucideIcon; label: string; disabled?: boolean; onClick: () => void }) {
  return (
    <button
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="flex h-8 items-center gap-1.5 rounded-[var(--radius-ctl)] px-2 text-[12px] text-fg-2 hover:bg-hover hover:text-fg disabled:opacity-35 disabled:hover:bg-transparent"
    >
      <Icon size={15} strokeWidth={1.75} />
      <span className="hidden xl:inline">{label}</span>
    </button>
  );
}

function ContextMenu({
  x,
  y,
  d,
  onClose,
  onProperties,
  onRemove,
  onRefresh,
}: {
  x: number;
  y: number;
  d: Download;
  onClose: () => void;
  onProperties: (d: Download) => void;
  onRemove: (d: Download) => void;
  onRefresh: (d: Download) => void;
}) {
  const act = useDownloadActions();
  const { queues, memberships, refreshQueues } = useDownloads();
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ x, y });

  useLayoutEffect(() => {
    const r = ref.current?.getBoundingClientRect();
    if (r) setPos({ x: Math.min(x, window.innerWidth - r.width - 8), y: Math.min(y, window.innerHeight - r.height - 8) });
  }, [x, y]);
  useEffect(() => {
    const close = () => onClose();
    window.addEventListener("mousedown", close);
    window.addEventListener("blur", close);
    window.addEventListener("keydown", close);
    return () => {
      window.removeEventListener("mousedown", close);
      window.removeEventListener("blur", close);
      window.removeEventListener("keydown", close);
    };
  }, [onClose]);

  const items: [LucideIcon, string, boolean, () => void][] = [
    [ExternalLink, "Open", d.status === "completed", () => act.open(d)],
    [FolderOpen, "Open containing folder", true, () => act.reveal(d)],
    [Play, "Resume", canResume(d), () => act.resume(d)],
    [Pause, "Pause", canPause(d), () => act.pause(d)],
    [RotateCcw, "Restart", true, () => act.restart(d)],
    [Square, "Cancel", d.status !== "completed" && d.status !== "cancelled", () => act.cancel(d)],
    [ClipboardCopy, "Copy download URL", true, () => act.copyUrl(d)],
    [Link2, "Refresh download address…", d.kind === "http" && d.status !== "completed", () => onRefresh(d)],
    [RefreshCw, "Recheck availability", true, () => act.recheck(d)],
    ...queues
      .filter((q) => memberships[d.id] !== q.id && d.status !== "completed")
      .map((q): [LucideIcon, string, boolean, () => void] => [ListOrdered, `Add to “${q.name}”`, true, () => void api.setDownloadQueue(d.id, q.id).then(refreshQueues, toastError)]),
    ...(memberships[d.id] != null
      ? [[ListOrdered, "Remove from queue", true, () => void api.setDownloadQueue(d.id, null).then(refreshQueues, toastError)] as [LucideIcon, string, boolean, () => void]]
      : []),
    [Trash2, "Remove…", true, () => onRemove(d)],
    [Info, "Properties", true, () => onProperties(d)],
  ];
  return (
    <div
      ref={ref}
      role="menu"
      style={{ left: pos.x, top: pos.y }}
      onMouseDown={(e) => e.stopPropagation()}
      className="fixed z-50 w-60 rounded-[var(--radius-surface)] border border-line bg-surface p-1 shadow-xl"
    >
      {items.map(([Icon, label, enabled, fn]) => (
        <button
          key={label}
          role="menuitem"
          disabled={!enabled}
          onClick={() => {
            fn();
            onClose();
          }}
          className="flex h-8 w-full items-center gap-3 rounded-[var(--radius-ctl)] px-2.5 text-left text-[13px] hover:bg-hover disabled:opacity-35 disabled:hover:bg-transparent"
        >
          <Icon size={15} strokeWidth={1.75} className="text-fg-2" />
          {label}
        </button>
      ))}
    </div>
  );
}

import React, { useEffect, useRef, useState } from "react";
import {
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { layout, palette, shadowStyles } from "../constants/theme";
import { WaitScreenVideo } from "../constants/Types";
import {
  addVideo,
  deleteVideo,
  getVideoUrl,
  reorderVideo,
  setVideoActive,
  updateVideo,
  useWaitScreenVideos,
} from "../hooks/useWaitScreenVideos";
import { readMp4Metadata } from "../utils/mp4";
import {
  VideoMetadata,
  VideoStatus,
  formatBitrate,
  formatDuration,
  formatSize,
  getVideoStatus,
  sequenceForDay,
  todayInLisbon,
  validateDateRange,
  validateVideo,
} from "../utils/waitScreenVideo";
import niceAlert from "./ui/Alert";

interface WaitScreenVideoManagerProps {
  compact: boolean;
  onFeedback: (tone: "success" | "error", message: string) => void;
}

interface SelectedFile {
  file: File;
  analysing: boolean;
  meta?: VideoMetadata;
  errors: string[];
  warnings: string[];
}

const FORMAT_HINT =
  "Vídeo MP4 (H.264), vertical 1080×1920, 30 fps, até 60 segundos e 100 MB. O totem reproduz sem som: a mensagem deve perceber-se só pela imagem.";
const FAST_START_HINT =
  'Ao exportar, ative "Fast Start" (ou "Otimizar para web").';
const DATES_HINT =
  "O último dia está incluído. Para um só dia, use a mesma data no início e no fim.";

const emptyForm = { title: "", startDate: "", endDate: "" };

const statusColors: Record<VideoStatus, string> = {
  "Em exibição": palette.success,
  Agendado: palette.accentSoft,
  Inativo: palette.textSecondary,
  Terminado: palette.textSecondary,
};

const webInputStyle: React.CSSProperties = {
  backgroundColor: "rgba(15, 23, 42, 0.85)",
  border: "1px solid rgba(99, 102, 241, 0.25)",
  borderRadius: 14,
  color: palette.textPrimary,
  padding: "12px 16px",
  fontSize: 15,
  fontFamily: "system-ui, sans-serif",
  width: "100%",
  boxSizing: "border-box",
  colorScheme: "dark",
};

const formatRange = (video: WaitScreenVideo) =>
  video.startDate === video.endDate
    ? video.startDate
    : `${video.startDate} a ${video.endDate}`;

const DateField: React.FC<{
  label: string;
  value: string;
  disabled: boolean;
  compact: boolean;
  onChange: (value: string) => void;
}> = ({ label, value, disabled, compact, onChange }) => (
  <View style={[styles.fieldGroup, !compact && styles.fieldInRow]}>
    <Text style={styles.fieldLabel}>{label}</Text>
    {Platform.OS === "web" ? (
      React.createElement("input", {
        type: "date",
        "aria-label": label,
        value,
        disabled,
        onChange: (event: any) => onChange(event.target.value),
        style: webInputStyle,
      })
    ) : (
      <TextInput
        style={styles.input}
        accessibilityLabel={label}
        placeholder="AAAA-MM-DD"
        placeholderTextColor="rgba(148, 163, 184, 0.6)"
        value={value}
        editable={!disabled}
        onChangeText={onChange}
      />
    )}
  </View>
);

const IconButton: React.FC<{
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  color?: string;
  disabled?: boolean;
  onPress: () => void;
}> = ({ label, icon, color = palette.accentSoft, disabled, onPress }) => (
  <TouchableOpacity
    accessibilityRole="button"
    accessibilityLabel={label}
    style={[styles.iconButton, disabled && styles.disabled]}
    onPress={onPress}
    disabled={disabled}
  >
    <Ionicons name={icon} size={18} color={color} />
  </TouchableOpacity>
);

const WaitScreenVideoManager: React.FC<WaitScreenVideoManagerProps> = ({
  compact,
  onFeedback,
}) => {
  const { videos, loading, error } = useWaitScreenVideos();
  const [today, setToday] = useState(() => todayInLisbon());
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<{ title: string; url: string } | null>(
    null
  );

  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<WaitScreenVideo | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [selected, setSelected] = useState<SelectedFile | null>(null);
  const [formErrors, setFormErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const uploadController = useRef<AbortController | null>(null);
  // Identifica a última escolha, para ignorar análises que já não interessam.
  const selectionId = useRef(0);

  useEffect(() => {
    const timer = setInterval(() => setToday(todayInLisbon()), 60_000);
    return () => clearInterval(timer);
  }, []);

  const current = videos.filter(
    (video) => getVideoStatus(video, today) !== "Terminado"
  );
  const ended = videos.filter(
    (video) => getVideoStatus(video, today) === "Terminado"
  );
  const todaySequence = sequenceForDay(videos, today);

  const openForm = (video: WaitScreenVideo | null) => {
    selectionId.current += 1;
    setEditing(video);
    setForm(
      video
        ? {
            title: video.title,
            startDate: video.startDate,
            endDate: video.endDate,
          }
        : emptyForm
    );
    setSelected(null);
    setFormErrors([]);
    setShowForm(true);
  };

  const closeForm = () => {
    if (saving) return;
    selectionId.current += 1;
    setShowForm(false);
  };

  const handleFile = async (file: File) => {
    const selection = ++selectionId.current;
    setFormErrors([]);
    setSelected({ file, analysing: true, errors: [], warnings: [] });

    let next: SelectedFile;
    try {
      const meta = await readMp4Metadata(file);
      next = { file, analysing: false, meta, ...validateVideo(meta) };
    } catch (err) {
      console.error("Erro ao analisar vídeo:", err);
      next = {
        file,
        analysing: false,
        errors: [
          "Não foi possível analisar o ficheiro. Confirme que é um MP4 completo e volte a exportá-lo.",
        ],
        warnings: [],
      };
    }
    if (selection === selectionId.current) setSelected(next);
  };

  const pickFile = () => {
    if (saving) return;
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "video/mp4,.mp4";
    input.onchange = () => {
      const file = input.files?.[0];
      if (file) handleFile(file);
    };
    input.click();
  };

  const handleSave = async () => {
    if (saving) return;

    const errors: string[] = [];
    const title = form.title.trim();
    if (!title) errors.push("Indique o título.");
    errors.push(...validateDateRange(form.startDate, form.endDate));
    if (!editing && !selected) errors.push("Escolha o ficheiro de vídeo.");
    if (selected?.analysing)
      errors.push("Aguarde pela análise do ficheiro de vídeo.");
    if (selected && selected.errors.length > 0)
      errors.push("Escolha um ficheiro de vídeo válido.");
    setFormErrors(errors);
    if (errors.length > 0) return;

    const details = { ...form, title };
    const controller = new AbortController();
    uploadController.current = controller;
    const upload = selected?.meta && {
      file: selected.file,
      durationMs: Math.round(selected.meta.durationSeconds * 1000),
      onProgress: setProgress,
      signal: controller.signal,
    };

    setSaving(true);
    setProgress(upload ? 0 : null);
    const result = editing
      ? await updateVideo(editing.id, details, upload)
      : await addVideo(details, upload!);
    setSaving(false);
    setProgress(null);
    uploadController.current = null;

    const orphan = result.orphanPath
      ? ` O ficheiro ${result.orphanPath} ficou por apagar no Storage.`
      : "";
    if (result.status === "ok") {
      setShowForm(false);
      onFeedback(
        orphan ? "error" : "success",
        `${editing ? "Vídeo atualizado." : "Vídeo adicionado."}${orphan}`
      );
    } else if (result.status === "cancelled") {
      setFormErrors([`Upload cancelado. Nada foi alterado.${orphan}`]);
    } else {
      setFormErrors([
        `Não foi possível gravar o vídeo. Tente novamente.${orphan}`,
      ]);
    }
  };

  const runAction = async (action: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await action();
    } finally {
      setBusy(false);
    }
  };

  const handleMove = (video: WaitScreenVideo, direction: "up" | "down") =>
    runAction(async () => {
      if (!(await reorderVideo(video.id, direction, today))) {
        onFeedback("error", "Erro ao alterar a ordem dos vídeos.");
      }
    });

  const handleToggle = (video: WaitScreenVideo) =>
    runAction(async () => {
      const success = await setVideoActive(video.id, !video.active);
      onFeedback(
        success ? "success" : "error",
        success
          ? video.active
            ? "Vídeo desativado."
            : "Vídeo ativado."
          : "Erro ao alterar o estado do vídeo."
      );
    });

  const handleDelete = (video: WaitScreenVideo) =>
    niceAlert(
      "Apagar Vídeo",
      `Tem certeza que deseja apagar "${video.title}"?`,
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Apagar",
          style: "destructive",
          onPress: () =>
            runAction(async () => {
              const result = await deleteVideo(video);
              if (result.status !== "ok") {
                onFeedback("error", "Erro ao apagar vídeo.");
              } else if (result.orphanPath) {
                onFeedback(
                  "error",
                  `O vídeo foi retirado, mas o ficheiro ${result.orphanPath} ficou por apagar no Storage.`
                );
              } else {
                onFeedback("success", "Vídeo apagado.");
              }
            }),
        },
      ]
    );

  const handlePreview = (video: WaitScreenVideo) =>
    runAction(async () => {
      try {
        setPreview({
          title: video.title,
          url: await getVideoUrl(video.storagePath),
        });
      } catch (err) {
        console.error("Erro ao abrir vídeo:", err);
        onFeedback("error", "Erro ao abrir o vídeo.");
      }
    });

  const renderVideo = (video: WaitScreenVideo, position?: number) => {
    const status = getVideoStatus(video, today);
    return (
      <View
        key={video.id}
        style={[
          styles.card,
          compact && styles.cardCompact,
          status === "Terminado" && styles.cardEnded,
        ]}
      >
        {position !== undefined && (
          <View style={styles.orderControls}>
            <IconButton
              label={`Mover "${video.title}" para cima`}
              icon="chevron-up"
              disabled={busy || position === 0}
              onPress={() => handleMove(video, "up")}
            />
            <Text style={styles.position}>{position + 1}</Text>
            <IconButton
              label={`Mover "${video.title}" para baixo`}
              icon="chevron-down"
              disabled={busy || position === current.length - 1}
              onPress={() => handleMove(video, "down")}
            />
          </View>
        )}
        <View style={styles.cardBody}>
          <Text style={styles.videoTitle}>{video.title}</Text>
          <Text style={styles.videoDates}>{formatRange(video)}</Text>
          <Text style={styles.hintText}>
            {`${formatDuration(video.durationMs / 1000)} · ${formatSize(video.sizeBytes)}`}
          </Text>
          <Text style={[styles.status, { color: statusColors[status] }]}>
            {status}
          </Text>
        </View>
        <View style={styles.actions}>
          {Platform.OS === "web" && (
            <IconButton
              label={`Pré-visualizar "${video.title}"`}
              icon="play-outline"
              disabled={busy}
              onPress={() => handlePreview(video)}
            />
          )}
          <IconButton
            label={`${video.active ? "Desativar" : "Ativar"} "${video.title}"`}
            icon={video.active ? "eye-outline" : "eye-off-outline"}
            disabled={busy}
            onPress={() => handleToggle(video)}
          />
          <IconButton
            label={`Editar "${video.title}"`}
            icon="pencil-outline"
            disabled={busy}
            onPress={() => openForm(video)}
          />
          <IconButton
            label={`Apagar "${video.title}"`}
            icon="trash-outline"
            color={palette.danger}
            disabled={busy}
            onPress={() => handleDelete(video)}
          />
        </View>
      </View>
    );
  };

  const renderSelectedFile = () => {
    if (!selected) {
      return editing ? (
        <Text style={styles.hintText}>
          Mantém-se o vídeo atual se não escolher outro ficheiro.
        </Text>
      ) : null;
    }
    const { file, analysing, meta, errors, warnings } = selected;
    return (
      <View style={styles.fileSummary}>
        <Text style={styles.fileName}>{file.name}</Text>
        {analysing && <Text style={styles.hintText}>A analisar vídeo...</Text>}
        {meta && errors.length === 0 && (
          <Text style={styles.hintText}>
            {[
              `${meta.width}×${meta.height}`,
              `${Math.round(meta.fps * 100) / 100} fps`.replace(".", ","),
              formatDuration(meta.durationSeconds),
              formatBitrate(meta.bitrate),
              formatSize(meta.sizeBytes),
            ].join(" · ")}
          </Text>
        )}
        {errors.map((message) => (
          <Text key={message} style={styles.errorText}>
            {message}
          </Text>
        ))}
        {warnings.map((message) => (
          <Text key={message} style={styles.warningText}>
            {`Aviso: ${message}`}
          </Text>
        ))}
      </View>
    );
  };

  const saveDisabled = saving || !!selected?.analysing;
  const uploading = progress !== null;
  // A 100% já só falta gravar o registo, e isso não se cancela.
  const cancelDisabled = saving && (!uploading || progress >= 100);

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Vídeos do Totem</Text>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Novo Vídeo"
          style={styles.primaryButton}
          onPress={() => openForm(null)}
        >
          <Ionicons name="add" size={20} color={palette.textPrimary} />
          <Text style={styles.primaryButtonText}>Novo Vídeo</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <Text style={styles.message}>A carregar vídeos...</Text>
      ) : error ? (
        <Text style={[styles.message, styles.errorText]}>{error}</Text>
      ) : videos.length === 0 ? (
        <Text style={styles.message}>Ainda não existem vídeos.</Text>
      ) : (
        <ScrollView style={styles.list} showsVerticalScrollIndicator={false}>
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{`Hoje no totem (${today})`}</Text>
            <Text style={styles.hintText}>
              {todaySequence.length === 0
                ? "Não há vídeos para hoje."
                : todaySequence
                    .map((video, index) => `${index + 1}. ${video.title}`)
                    .join("  →  ")}
            </Text>
          </View>

          {current.length > 0 && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Ordem de passagem</Text>
              <Text style={styles.hintText}>
                Os vídeos que coincidem na mesma data passam por esta ordem.
              </Text>
              {current.map((video, index) => renderVideo(video, index))}
            </View>
          )}

          {ended.length > 0 && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Terminados</Text>
              {ended.map((video) => renderVideo(video))}
            </View>
          )}
        </ScrollView>
      )}

      <Modal
        visible={showForm}
        transparent
        animationType="fade"
        onRequestClose={closeForm}
      >
        <View style={styles.modalOverlay}>
          <ScrollView
            style={styles.modalScroll}
            contentContainerStyle={styles.modalScrollContent}
          >
            <View style={styles.modalContent}>
              <Text style={styles.modalTitle}>
                {editing ? "Editar Vídeo" : "Novo Vídeo"}
              </Text>

              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>Título</Text>
                <TextInput
                  style={styles.input}
                  accessibilityLabel="Título"
                  placeholder="Ex.: Feliz Natal 2026"
                  placeholderTextColor="rgba(148, 163, 184, 0.6)"
                  value={form.title}
                  editable={!saving}
                  onChangeText={(title) =>
                    setForm((prev) => ({ ...prev, title }))
                  }
                />
              </View>

              <View style={[styles.fieldRow, compact && styles.fieldRowCompact]}>
                <DateField
                  label="Data de início"
                  value={form.startDate}
                  disabled={saving}
                  compact={compact}
                  onChange={(startDate) =>
                    setForm((prev) => ({ ...prev, startDate }))
                  }
                />
                <DateField
                  label="Data de fim"
                  value={form.endDate}
                  disabled={saving}
                  compact={compact}
                  onChange={(endDate) =>
                    setForm((prev) => ({ ...prev, endDate }))
                  }
                />
              </View>
              <Text style={styles.hintText}>{DATES_HINT}</Text>

              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>Ficheiro de vídeo</Text>
                <Text style={styles.hintText}>{FORMAT_HINT}</Text>
                <Text style={styles.hintText}>{FAST_START_HINT}</Text>
                {Platform.OS === "web" ? (
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel="Escolher ficheiro"
                    style={[
                      styles.primaryButton,
                      styles.fileButton,
                      saving && styles.disabled,
                    ]}
                    onPress={pickFile}
                    disabled={saving}
                  >
                    <Ionicons
                      name="cloud-upload-outline"
                      size={20}
                      color={palette.textPrimary}
                    />
                    <Text style={styles.primaryButtonText}>
                      {selected || editing
                        ? "Escolher outro ficheiro"
                        : "Escolher ficheiro"}
                    </Text>
                  </TouchableOpacity>
                ) : (
                  <Text style={styles.warningText}>
                    Só é possível carregar vídeos na versão web.
                  </Text>
                )}
                {renderSelectedFile()}
              </View>

              {uploading && (
                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>
                    {`A carregar: ${progress}%`}
                  </Text>
                  <View style={styles.progressTrack}>
                    <View
                      style={[styles.progressBar, { width: `${progress}%` }]}
                    />
                  </View>
                </View>
              )}

              {formErrors.map((message) => (
                <Text key={message} style={styles.errorText}>
                  {message}
                </Text>
              ))}

              <View style={styles.modalButtons}>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="Guardar"
                  style={[styles.modalButton, saveDisabled && styles.disabled]}
                  onPress={handleSave}
                  disabled={saveDisabled}
                >
                  <Text style={styles.modalButtonText}>
                    {saving ? "A guardar..." : "Guardar"}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel={uploading ? "Cancelar upload" : "Cancelar"}
                  style={[
                    styles.modalButton,
                    styles.modalButtonSecondary,
                    cancelDisabled && styles.disabled,
                  ]}
                  onPress={() =>
                    saving ? uploadController.current?.abort() : closeForm()
                  }
                  disabled={cancelDisabled}
                >
                  <Text
                    style={[
                      styles.modalButtonText,
                      styles.modalButtonTextSecondary,
                    ]}
                  >
                    {uploading ? "Cancelar upload" : "Cancelar"}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </ScrollView>
        </View>
      </Modal>

      <Modal
        visible={!!preview}
        transparent
        animationType="fade"
        onRequestClose={() => setPreview(null)}
      >
        <View style={styles.modalOverlay}>
          {preview && (
            <View style={styles.previewContent}>
              <Text style={styles.modalTitle}>{preview.title}</Text>
              {React.createElement("video", {
                src: preview.url,
                "aria-label": preview.title,
                controls: true,
                autoPlay: true,
                muted: true,
                loop: true,
                playsInline: true,
                style: { maxHeight: "70vh", maxWidth: "100%" },
              })}
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Fechar"
                style={styles.primaryButton}
                onPress={() => setPreview(null)}
              >
                <Text style={styles.primaryButtonText}>Fechar</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </Modal>
    </View>
  );
};

export default WaitScreenVideoManager;

const styles = StyleSheet.create({
  container: {
    backgroundColor: palette.surfaceElevated,
    borderRadius: layout.radius.lg,
    padding: layout.spacing.lg,
    gap: layout.spacing.lg,
    width: "100%",
    ...shadowStyles.soft,
  },
  header: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    alignItems: "center",
    gap: layout.spacing.sm,
  },
  title: {
    fontSize: 22,
    fontWeight: "700",
    color: palette.textPrimary,
  },
  primaryButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: palette.accent,
    borderRadius: layout.radius.md,
    paddingVertical: layout.spacing.sm,
    paddingHorizontal: layout.spacing.md,
    gap: layout.spacing.xs,
  },
  primaryButtonText: {
    color: palette.textPrimary,
    fontSize: 14,
    fontWeight: "600",
  },
  message: {
    color: palette.textSecondary,
    fontSize: 14,
    textAlign: "center",
    padding: layout.spacing.xl,
  },
  list: {
    maxHeight: 620,
  },
  section: {
    gap: layout.spacing.sm,
    marginBottom: layout.spacing.lg,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: palette.textPrimary,
  },
  hintText: {
    color: palette.textSecondary,
    fontSize: 12,
  },
  errorText: {
    color: palette.danger,
    fontSize: 13,
  },
  warningText: {
    color: "#fbbf24",
    fontSize: 13,
  },
  disabled: {
    opacity: 0.4,
  },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: layout.spacing.md,
    backgroundColor: palette.surface,
    borderRadius: layout.radius.md,
    padding: layout.spacing.md,
  },
  cardCompact: {
    flexWrap: "wrap",
  },
  cardEnded: {
    opacity: 0.65,
  },
  orderControls: {
    alignItems: "center",
  },
  position: {
    color: palette.textPrimary,
    fontSize: 14,
    fontWeight: "700",
  },
  cardBody: {
    flex: 1,
    minWidth: 160,
    gap: 4,
  },
  videoTitle: {
    color: palette.textPrimary,
    fontSize: 15,
    fontWeight: "600",
  },
  videoDates: {
    color: palette.accentSoft,
    fontSize: 12,
    fontWeight: "600",
  },
  status: {
    fontSize: 12,
    fontWeight: "700",
  },
  actions: {
    flexDirection: "row",
    gap: layout.spacing.xs,
  },
  iconButton: {
    padding: 6,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    justifyContent: "center",
    alignItems: "center",
    padding: layout.spacing.lg,
  },
  modalScroll: {
    width: "100%",
    maxWidth: 560,
    maxHeight: "90%",
  },
  modalScrollContent: {
    flexGrow: 1,
  },
  modalContent: {
    backgroundColor: palette.surface,
    borderRadius: layout.radius.lg,
    padding: layout.spacing.xl,
    gap: layout.spacing.md,
  },
  previewContent: {
    backgroundColor: palette.surface,
    borderRadius: layout.radius.lg,
    padding: layout.spacing.lg,
    gap: layout.spacing.md,
    alignItems: "center",
    maxWidth: "100%",
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: palette.textPrimary,
    textAlign: "center",
  },
  fieldGroup: {
    gap: 6,
  },
  fieldRow: {
    flexDirection: "row",
    gap: layout.spacing.md,
  },
  fieldInRow: {
    flex: 1,
  },
  fieldRowCompact: {
    flexDirection: "column",
  },
  fieldLabel: {
    color: palette.textSecondary,
    fontSize: 13,
    fontWeight: "600",
  },
  input: {
    backgroundColor: "rgba(15, 23, 42, 0.85)",
    borderWidth: 1,
    borderColor: "rgba(99, 102, 241, 0.25)",
    borderRadius: layout.radius.md,
    color: palette.textPrimary,
    paddingHorizontal: layout.spacing.md,
    paddingVertical: 12,
    fontSize: 15,
  },
  fileButton: {
    alignSelf: "flex-start",
  },
  fileSummary: {
    gap: 4,
  },
  fileName: {
    color: palette.textPrimary,
    fontSize: 13,
    fontWeight: "600",
  },
  progressTrack: {
    height: 8,
    borderRadius: 4,
    overflow: "hidden",
    backgroundColor: "rgba(99, 102, 241, 0.25)",
  },
  progressBar: {
    height: "100%",
    backgroundColor: palette.accentSoft,
  },
  modalButtons: {
    flexDirection: "row",
    gap: layout.spacing.sm,
  },
  modalButton: {
    flex: 1,
    backgroundColor: palette.accent,
    borderRadius: layout.radius.md,
    paddingVertical: 12,
    alignItems: "center",
  },
  modalButtonSecondary: {
    backgroundColor: "transparent",
    borderWidth: 1,
    borderColor: palette.accent,
  },
  modalButtonText: {
    color: palette.textPrimary,
    fontSize: 16,
    fontWeight: "600",
  },
  modalButtonTextSecondary: {
    color: palette.accentSoft,
  },
});

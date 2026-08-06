import React, { useMemo, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Modal,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useEvents } from "../hooks/useEvents";
import { useImages } from "../hooks/useImages";
import { palette, layout, shadowStyles } from "../constants/theme";
import { EventItem } from "../constants/Types";
import niceAlert from "./ui/Alert";
import SmartImage from "./SmartImage";

interface EventsManagerProps {
  compact: boolean;
  onFeedback: (tone: "success" | "error", message: string) => void;
}

interface EventFormState {
  title: string;
  startDate: string;
  endDate: string;
  startTime: string;
  endTime: string;
  location: string;
  summary: string;
  imagePath: string;
  eventUrl: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
}

const emptyEventForm: EventFormState = {
  title: "",
  startDate: "",
  endDate: "",
  startTime: "",
  endTime: "",
  location: "",
  summary: "",
  imagePath: "",
  eventUrl: "",
  contactName: "",
  contactEmail: "",
  contactPhone: "",
};

const TITLE_MAX = 50;
const SUMMARY_MAX = 250;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^\d{2}:\d{2}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const webInputStyle: React.CSSProperties = {
  backgroundColor: "rgba(15, 23, 42, 0.85)",
  border: "1px solid rgba(99, 102, 241, 0.25)",
  borderRadius: 14,
  color: palette.textPrimary,
  padding: "12px 16px",
  fontSize: 15,
  fontFamily: "inherit",
  width: "100%",
  boxSizing: "border-box",
  colorScheme: "dark",
};

const renderWebDateTimeInput = (
  type: "date" | "time",
  value: string,
  onChange: (value: string) => void
) =>
  React.createElement("input", {
    type,
    value,
    onChange: (event: any) => onChange(event.target.value),
    style: webInputStyle,
  });

interface DateTimeFieldProps {
  label: string;
  type: "date" | "time";
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}

const DateTimeField: React.FC<DateTimeFieldProps> = ({
  label,
  type,
  value,
  onChange,
  placeholder,
}) => (
  <View style={styles.fieldGroup}>
    <Text style={styles.fieldLabel}>{label}</Text>
    {Platform.OS === "web" ? (
      renderWebDateTimeInput(type, value, onChange)
    ) : (
      <TextInput
        style={styles.modalInput}
        placeholder={placeholder}
        placeholderTextColor="rgba(148, 163, 184, 0.6)"
        value={value}
        onChangeText={onChange}
      />
    )}
  </View>
);

const validateEventForm = (form: EventFormState): string | null => {
  const title = form.title.trim();
  const summary = form.summary.trim();

  if (!title) return "O título é obrigatório.";
  if (title.length > TITLE_MAX)
    return `O título não pode exceder ${TITLE_MAX} caracteres.`;
  if (!form.startDate || !DATE_RE.test(form.startDate))
    return "A data de início é obrigatória (formato AAAA-MM-DD).";
  if (form.endDate && !DATE_RE.test(form.endDate))
    return "A data de fim deve ter o formato AAAA-MM-DD.";
  if (form.endDate && form.endDate < form.startDate)
    return "A data de fim não pode ser anterior à data de início.";
  if (form.startTime && !TIME_RE.test(form.startTime))
    return "O horário de início deve ter o formato HH:MM.";
  if (form.endTime && !TIME_RE.test(form.endTime))
    return "O horário de fim deve ter o formato HH:MM.";
  if (!summary) return "O resumo é obrigatório.";
  if (summary.length > SUMMARY_MAX)
    return `O resumo não pode exceder ${SUMMARY_MAX} caracteres.`;
  if (form.contactEmail.trim() && !EMAIL_RE.test(form.contactEmail.trim()))
    return "Indique um endereço de email válido para o contacto.";
  if (!form.eventUrl.trim() && !form.contactEmail.trim())
    return "Indique a hiperligação do evento ou, em alternativa, um contacto de email.";

  return null;
};

const formatEventWhen = (event: EventItem) => {
  const range =
    event.endDate && event.endDate !== event.startDate
      ? `${event.startDate} a ${event.endDate}`
      : event.startDate;
  const time = event.startTime
    ? ` · ${event.startTime}${event.endTime ? ` às ${event.endTime}` : ""}`
    : "";
  return `${range}${time}`;
};

const EventsManager: React.FC<EventsManagerProps> = ({
  compact,
  onFeedback,
}) => {
  const { events, loading, addEvent, updateEvent, deleteEvent } = useEvents();
  const { images, uploadImage, deleteImage } = useImages("events");

  const [showModal, setShowModal] = useState(false);
  const [editingEvent, setEditingEvent] = useState<EventItem | null>(null);
  const [form, setForm] = useState<EventFormState>(emptyEventForm);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const { upcoming, past } = useMemo(() => {
    const todayISO = new Date().toISOString().slice(0, 10);
    const upcomingList = events
      .filter((event) => event.startDate >= todayISO)
      .sort(
        (a, b) =>
          a.startDate.localeCompare(b.startDate) ||
          (a.startTime || "").localeCompare(b.startTime || "")
      );
    const pastList = events
      .filter((event) => event.startDate < todayISO)
      .sort((a, b) => b.startDate.localeCompare(a.startDate));
    return { upcoming: upcomingList, past: pastList };
  }, [events]);

  const findImageUrl = (path?: string) =>
    path ? images.find((image) => image.path === path)?.url : undefined;

  const handleAddEvent = () => {
    setEditingEvent(null);
    setForm(emptyEventForm);
    setShowModal(true);
  };

  const handleEditEvent = (event: EventItem) => {
    setEditingEvent(event);
    setForm({
      title: event.title,
      startDate: event.startDate,
      endDate: event.endDate || "",
      startTime: event.startTime || "",
      endTime: event.endTime || "",
      location: event.location || "",
      summary: event.summary,
      imagePath: event.imagePath || "",
      eventUrl: event.eventUrl || "",
      contactName: event.contactName || "",
      contactEmail: event.contactEmail || "",
      contactPhone: event.contactPhone || "",
    });
    setShowModal(true);
  };

  const handleImageUpload = async (file: File) => {
    if (!file.type.match(/^image\/(jpeg|jpg|png)$/)) {
      onFeedback("error", "Apenas imagens JPG e PNG são permitidas.");
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      onFeedback("error", "A imagem deve ter no máximo 2MB.");
      return;
    }

    setUploadingImage(true);
    try {
      const fileName = `${Date.now()}_${file.name}`;
      const success = await uploadImage(file, fileName);

      if (success) {
        setForm((prev) => ({ ...prev, imagePath: `events/${fileName}` }));
        onFeedback("success", "Imagem carregada com sucesso.");
      } else {
        onFeedback("error", "Erro ao carregar imagem.");
      }
    } catch (error) {
      onFeedback("error", "Erro ao carregar imagem.");
    } finally {
      setUploadingImage(false);
    }
  };

  const handlePickImage = () => {
    if (uploadingImage || typeof window === "undefined") return;

    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/jpeg,image/jpg,image/png";
    input.onchange = async (event: any) => {
      const file = event.target.files?.[0];
      if (file) {
        await handleImageUpload(file);
      }
    };
    input.click();
  };

  const handleSaveEvent = async () => {
    const validationError = validateEventForm(form);
    if (validationError) {
      onFeedback("error", validationError);
      return;
    }

    setSaving(true);
    try {
      const rawPayload: Record<string, string | undefined> = {
        title: form.title.trim(),
        startDate: form.startDate,
        endDate: form.endDate || undefined,
        startTime: form.startTime || undefined,
        endTime: form.endTime || undefined,
        location: form.location.trim() || undefined,
        summary: form.summary.trim(),
        imagePath: form.imagePath || undefined,
        eventUrl: form.eventUrl.trim() || undefined,
        contactName: form.contactName.trim() || undefined,
        contactEmail: form.contactEmail.trim() || undefined,
        contactPhone: form.contactPhone.trim() || undefined,
      };

      // O Firebase Realtime Database rejeita valores "undefined". Na criação
      // omitimos os campos opcionais em branco; na edição usamos "null" para
      // que campos previamente preenchidos e agora limpos sejam removidos.
      const success = editingEvent
        ? await updateEvent(
            editingEvent.id,
            Object.fromEntries(
              Object.entries(rawPayload).map(([key, value]) => [
                key,
                value === undefined ? null : value,
              ])
            )
          )
        : await addEvent(
            Object.fromEntries(
              Object.entries(rawPayload).filter(
                ([, value]) => value !== undefined
              )
            ) as Omit<EventItem, "id" | "createdAt" | "updatedAt">
          );

      if (success) {
        onFeedback(
          "success",
          editingEvent ? "Evento atualizado." : "Evento criado."
        );
        setShowModal(false);
      } else {
        onFeedback("error", "Erro ao salvar evento.");
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteEvent = (event: EventItem) => {
    if (deletingId) return;

    niceAlert(
      "Apagar Evento",
      `Tem certeza que deseja apagar "${event.title}"?`,
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Apagar",
          style: "destructive",
          onPress: async () => {
            setDeletingId(event.id);
            try {
              const success = await deleteEvent(event.id);
              if (success) {
                if (event.imagePath) {
                  await deleteImage(event.imagePath);
                }
                onFeedback("success", "Evento apagado.");
              } else {
                onFeedback("error", "Erro ao apagar evento.");
              }
            } finally {
              setDeletingId(null);
            }
          },
        },
      ]
    );
  };

  const renderEventCard = (event: EventItem, highlight: boolean, dimmed: boolean) => (
    <View
      key={event.id}
      style={[
        styles.eventCard,
        dimmed && styles.eventCardDimmed,
        compact && styles.eventCardCompact,
      ]}
    >
      <View style={styles.eventCardImageWrapper}>
        <SmartImage
          uri={findImageUrl(event.imagePath)}
          style={styles.eventCardImage}
        />
        {highlight && (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>Em breve</Text>
          </View>
        )}
      </View>
      <View style={styles.eventCardBody}>
        <View style={styles.eventCardHeader}>
          <Text style={styles.eventTitle} numberOfLines={1}>
            {event.title}
          </Text>
          <View style={styles.eventActions}>
            <TouchableOpacity
              style={styles.actionButton}
              onPress={() => handleEditEvent(event)}
            >
              <Ionicons
                name="pencil-outline"
                size={16}
                color={palette.accent}
              />
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.actionButton,
                deletingId === event.id && styles.actionButtonLoading,
              ]}
              onPress={() => handleDeleteEvent(event)}
              disabled={deletingId === event.id}
            >
              <Ionicons
                name={
                  deletingId === event.id ? "hourglass-outline" : "trash-outline"
                }
                size={16}
                color={palette.danger}
              />
            </TouchableOpacity>
          </View>
        </View>
        <Text style={styles.eventWhen}>{formatEventWhen(event)}</Text>
        {event.location && (
          <Text style={styles.eventLocation}>📍 {event.location}</Text>
        )}
        <Text style={styles.eventSummary} numberOfLines={2}>
          {event.summary}
        </Text>
      </View>
    </View>
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Eventos</Text>
        <TouchableOpacity style={styles.addButton} onPress={handleAddEvent}>
          <Ionicons name="add" size={20} color={palette.textPrimary} />
          <Text style={styles.addButtonText}>Novo Evento</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <Text style={styles.loadingText}>A carregar eventos...</Text>
      ) : events.length === 0 ? (
        <Text style={styles.loadingText}>Ainda não existem eventos.</Text>
      ) : (
        <ScrollView style={styles.eventsList} showsVerticalScrollIndicator={false}>
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Próximos Eventos</Text>
            {upcoming.length === 0 ? (
              <Text style={styles.emptySectionText}>
                Sem eventos futuros agendados.
              </Text>
            ) : (
              <View style={styles.eventsGrid}>
                {upcoming.map((event, index) =>
                  renderEventCard(event, index === 0, false)
                )}
              </View>
            )}
          </View>

          {past.length > 0 && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Eventos Passados</Text>
              <View style={styles.eventsGrid}>
                {past.map((event) => renderEventCard(event, false, true))}
              </View>
            </View>
          )}
        </ScrollView>
      )}

      <Modal
        visible={showModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowModal(false)}
      >
        <View style={styles.modalOverlay}>
          <ScrollView
            style={styles.modalScroll}
            contentContainerStyle={styles.modalScrollContent}
          >
            <View style={styles.modalContent}>
              <Text style={styles.modalTitle}>
                {editingEvent ? "Editar Evento" : "Novo Evento"}
              </Text>

              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>Título</Text>
                <TextInput
                  style={styles.modalInput}
                  placeholder="Título do evento"
                  placeholderTextColor="rgba(148, 163, 184, 0.6)"
                  value={form.title}
                  maxLength={TITLE_MAX}
                  onChangeText={(value) =>
                    setForm((prev) => ({ ...prev, title: value }))
                  }
                />
                <Text style={styles.counterText}>
                  {form.title.length}/{TITLE_MAX}
                </Text>
              </View>

              <View style={styles.fieldRow}>
                <DateTimeField
                  label="Data de início"
                  type="date"
                  value={form.startDate}
                  onChange={(value) =>
                    setForm((prev) => ({ ...prev, startDate: value }))
                  }
                  placeholder="AAAA-MM-DD"
                />
                <DateTimeField
                  label="Data de fim (opcional)"
                  type="date"
                  value={form.endDate}
                  onChange={(value) =>
                    setForm((prev) => ({ ...prev, endDate: value }))
                  }
                  placeholder="AAAA-MM-DD"
                />
              </View>

              <View style={styles.fieldRow}>
                <DateTimeField
                  label="Hora de início (opcional)"
                  type="time"
                  value={form.startTime}
                  onChange={(value) =>
                    setForm((prev) => ({ ...prev, startTime: value }))
                  }
                  placeholder="HH:MM"
                />
                <DateTimeField
                  label="Hora de fim (opcional)"
                  type="time"
                  value={form.endTime}
                  onChange={(value) =>
                    setForm((prev) => ({ ...prev, endTime: value }))
                  }
                  placeholder="HH:MM"
                />
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>Local (opcional)</Text>
                <TextInput
                  style={styles.modalInput}
                  placeholder="Ex.: Biblioteca da DGADR, Lisboa"
                  placeholderTextColor="rgba(148, 163, 184, 0.6)"
                  value={form.location}
                  onChangeText={(value) =>
                    setForm((prev) => ({ ...prev, location: value }))
                  }
                />
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>Resumo</Text>
                <TextInput
                  style={[styles.modalInput, styles.modalTextArea]}
                  placeholder="Texto breve, apelativo e informativo"
                  placeholderTextColor="rgba(148, 163, 184, 0.6)"
                  value={form.summary}
                  maxLength={SUMMARY_MAX}
                  onChangeText={(value) =>
                    setForm((prev) => ({ ...prev, summary: value }))
                  }
                  multiline
                  numberOfLines={3}
                />
                <Text style={styles.counterText}>
                  {form.summary.length}/{SUMMARY_MAX}
                </Text>
              </View>

              <View style={styles.imageUploadSection}>
                <Text style={styles.fieldLabel}>Imagem promocional</Text>
                <Text style={styles.hintText}>
                  JPG ou PNG, máx. 2MB. Resolução recomendada: 1140 x 570 px.
                </Text>

                <View style={styles.imageUploadRow}>
                  <SmartImage
                    uri={findImageUrl(form.imagePath)}
                    style={styles.imagePreview}
                  />
                  <TouchableOpacity
                    style={[
                      styles.uploadButton,
                      uploadingImage && styles.uploadButtonDisabled,
                    ]}
                    onPress={handlePickImage}
                    disabled={uploadingImage}
                  >
                    <Ionicons
                      name={
                        uploadingImage
                          ? "hourglass-outline"
                          : "cloud-upload-outline"
                      }
                      size={20}
                      color={
                        uploadingImage
                          ? palette.textSecondary
                          : palette.textPrimary
                      }
                    />
                    <Text
                      style={[
                        styles.uploadButtonText,
                        uploadingImage && styles.uploadButtonTextDisabled,
                      ]}
                    >
                      {uploadingImage ? "A carregar..." : "Carregar Imagem"}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>
                  Hiperligação para a página oficial (opcional)
                </Text>
                <TextInput
                  style={styles.modalInput}
                  placeholder="https://..."
                  placeholderTextColor="rgba(148, 163, 184, 0.6)"
                  value={form.eventUrl}
                  onChangeText={(value) =>
                    setForm((prev) => ({ ...prev, eventUrl: value }))
                  }
                  autoCapitalize="none"
                />
              </View>

              <Text style={styles.hintText}>
                Se não existir hiperligação, indique pelo menos um contacto
                (nome, email ou telefone) para informações ou inscrições.
              </Text>

              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>Nome do contacto (opcional)</Text>
                <TextInput
                  style={styles.modalInput}
                  placeholder="Entidade, área ou pessoa de contacto"
                  placeholderTextColor="rgba(148, 163, 184, 0.6)"
                  value={form.contactName}
                  onChangeText={(value) =>
                    setForm((prev) => ({ ...prev, contactName: value }))
                  }
                />
              </View>

              <View style={styles.fieldRow}>
                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>Email do contacto</Text>
                  <TextInput
                    style={styles.modalInput}
                    placeholder="nome@exemplo.pt"
                    placeholderTextColor="rgba(148, 163, 184, 0.6)"
                    value={form.contactEmail}
                    onChangeText={(value) =>
                      setForm((prev) => ({ ...prev, contactEmail: value }))
                    }
                    autoCapitalize="none"
                    keyboardType="email-address"
                  />
                </View>
                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>Telefone (opcional)</Text>
                  <TextInput
                    style={styles.modalInput}
                    placeholder="+351 XXX XXX XXX"
                    placeholderTextColor="rgba(148, 163, 184, 0.6)"
                    value={form.contactPhone}
                    onChangeText={(value) =>
                      setForm((prev) => ({ ...prev, contactPhone: value }))
                    }
                  />
                </View>
              </View>

              <View style={styles.modalButtons}>
                <TouchableOpacity
                  style={[
                    styles.modalButton,
                    saving && styles.uploadButtonDisabled,
                  ]}
                  onPress={handleSaveEvent}
                  disabled={saving}
                >
                  <Text style={styles.modalButtonText}>
                    {saving ? "A guardar..." : "Salvar"}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.modalButton, styles.modalButtonSecondary]}
                  onPress={() => setShowModal(false)}
                >
                  <Text
                    style={[
                      styles.modalButtonText,
                      styles.modalButtonTextSecondary,
                    ]}
                  >
                    Cancelar
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
};

export default EventsManager;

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
    justifyContent: "space-between",
    alignItems: "center",
  },
  title: {
    fontSize: 22,
    fontWeight: "700",
    color: palette.textPrimary,
  },
  addButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: palette.accent,
    borderRadius: layout.radius.md,
    paddingVertical: layout.spacing.sm,
    paddingHorizontal: layout.spacing.md,
    gap: layout.spacing.xs,
  },
  addButtonText: {
    color: palette.textPrimary,
    fontSize: 14,
    fontWeight: "600",
  },
  loadingText: {
    color: palette.textSecondary,
    fontSize: 14,
    textAlign: "center",
    padding: layout.spacing.xl,
  },
  eventsList: {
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
  emptySectionText: {
    color: palette.textSecondary,
    fontSize: 13,
  },
  eventsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: layout.spacing.md,
  },
  eventCard: {
    width: 260,
    backgroundColor: palette.surface,
    borderRadius: layout.radius.md,
    overflow: "hidden",
  },
  eventCardCompact: {
    width: "100%",
  },
  eventCardDimmed: {
    opacity: 0.65,
  },
  eventCardImageWrapper: {
    position: "relative",
  },
  eventCardImage: {
    width: "100%",
    height: 130,
  },
  badge: {
    position: "absolute",
    top: layout.spacing.sm,
    left: layout.spacing.sm,
    backgroundColor: palette.accent,
    borderRadius: layout.radius.sm,
    paddingHorizontal: layout.spacing.sm,
    paddingVertical: 4,
  },
  badgeText: {
    color: palette.textPrimary,
    fontSize: 11,
    fontWeight: "700",
  },
  eventCardBody: {
    padding: layout.spacing.md,
    gap: 4,
  },
  eventCardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: layout.spacing.sm,
  },
  eventTitle: {
    color: palette.textPrimary,
    fontSize: 15,
    fontWeight: "600",
    flex: 1,
  },
  eventActions: {
    flexDirection: "row",
    gap: layout.spacing.xs,
  },
  actionButton: {
    padding: 6,
  },
  actionButtonLoading: {
    opacity: 0.6,
  },
  eventWhen: {
    color: palette.accent,
    fontSize: 12,
    fontWeight: "600",
  },
  eventLocation: {
    color: palette.textSecondary,
    fontSize: 12,
  },
  eventSummary: {
    color: palette.textSecondary,
    fontSize: 13,
    marginTop: 4,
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
  modalTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: palette.textPrimary,
    textAlign: "center",
  },
  fieldGroup: {
    flex: 1,
    gap: 4,
  },
  fieldRow: {
    flexDirection: "row",
    gap: layout.spacing.md,
  },
  fieldLabel: {
    color: palette.textSecondary,
    fontSize: 13,
    fontWeight: "600",
  },
  counterText: {
    color: palette.textSecondary,
    fontSize: 11,
    textAlign: "right",
  },
  hintText: {
    color: palette.textSecondary,
    fontSize: 12,
  },
  modalInput: {
    backgroundColor: "rgba(15, 23, 42, 0.85)",
    borderWidth: 1,
    borderColor: "rgba(99, 102, 241, 0.25)",
    borderRadius: layout.radius.md,
    color: palette.textPrimary,
    paddingHorizontal: layout.spacing.md,
    paddingVertical: 12,
    fontSize: 15,
  },
  modalTextArea: {
    minHeight: 80,
    textAlignVertical: "top",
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
    color: palette.accent,
  },
  imageUploadSection: {
    gap: layout.spacing.sm,
  },
  imageUploadRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: layout.spacing.md,
  },
  imagePreview: {
    width: 100,
    height: 70,
    borderRadius: layout.radius.sm,
  },
  uploadButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: palette.accent,
    borderRadius: layout.radius.md,
    paddingVertical: layout.spacing.sm,
    paddingHorizontal: layout.spacing.md,
    gap: layout.spacing.xs,
    justifyContent: "center",
  },
  uploadButtonDisabled: {
    opacity: 0.6,
  },
  uploadButtonText: {
    color: palette.textPrimary,
    fontSize: 14,
    fontWeight: "600",
  },
  uploadButtonTextDisabled: {
    color: palette.textSecondary,
  },
});

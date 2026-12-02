import {
    Alert,
    Autocomplete,
    Backdrop,
    Box,
    Button,
    CircularProgress,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    Drawer,
    IconButton,
    LinearProgress,
    Paper,
    Snackbar,
    TextField,
    Tooltip,
    Typography,
} from "@mui/material";
import {
    useCallback,
    useEffect,
    useRef,
    useState,
} from "react";
import {
    fetchMicroEntries,
    saveMicroEntry,
} from "../../api/microEntriesApi";
import {
    MICRO_ENTRY_VIEWS,
    microEntryViewGroup,
    type MicroEntry,
    type MicroEntryContext,
} from "../../types/microEntry";
import { captureApplication, type ApplicationSnapshot } from "../../utils/captureApplication";

const REQUIRED_ENTRY_COUNT = 5;

function contextLabel(context: MicroEntryContext): string {
    const values = [
        typeof context.mode_label === "string"
            ? context.mode_label
            : null,
        typeof context.selected_artist_name === "string"
            ? context.selected_artist_name
            : null,
        typeof context.selected_cluster_id === "number"
            ? `Cluster ${context.selected_cluster_id}`
            : null,
    ].filter(Boolean);
    return values.join(" · ") || "Current exploration view";
}

export function MicroEntryJournal({
    participantId,
    context,
    onChangeParticipant,
}: {
    participantId: string;
    context: MicroEntryContext;
    onChangeParticipant: () => void;
}) {
    const [entries, setEntries] = useState<MicroEntry[]>([]);
    const [loadingEntries, setLoadingEntries] = useState(true);
    const [activeEntry, setActiveEntry] = useState<MicroEntry | null>(null);
    const [drawerOpen, setDrawerOpen] = useState(false);
    const [journalOpen, setJournalOpen] = useState(false);
    const [saving, setSaving] = useState(false);
    const [capturing, setCapturing] = useState(false);
    const [snapshot, setSnapshot] = useState<ApplicationSnapshot | null>(null);
    const [previewOpen, setPreviewOpen] = useState(false);
    const [pattern, setPattern] = useState("");
    const [views, setViews] = useState<string[]>([]);
    const [explanation, setExplanation] = useState("");
    const [error, setError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const capturingRef = useRef(false);
    const savingRef = useRef(false);

    useEffect(() => {
        const controller = new AbortController();
        fetchMicroEntries(participantId, controller.signal)
            .then(setEntries)
            .catch((reason: unknown) => {
                if (!controller.signal.aborted) {
                    setError(
                        reason instanceof Error
                            ? reason.message
                            : "Micro-entries could not be loaded.",
                    );
                }
            })
            .finally(() => {
                if (!controller.signal.aborted) {
                    setLoadingEntries(false);
                }
            });
        return () => controller.abort();
    }, [participantId]);

    const openEntry = useCallback(async (entry: MicroEntry | null) => {
        if (capturingRef.current || savingRef.current) return;
        capturingRef.current = true;
        setCapturing(true);
        setError(null);
        setNotice(null);
        try {
            const captured = await captureApplication(context);
            setSnapshot(captured);
            setActiveEntry(entry);
            setPattern(entry?.pattern ?? "");
            setViews(entry?.views ?? []);
            setExplanation(entry?.explanation ?? "");
            setJournalOpen(false);
            setDrawerOpen(true);
        } catch {
            setSnapshot(null);
            setError("The application view could not be captured completely. Please wait for the views to finish loading and try again.");
        } finally {
            capturingRef.current = false;
            setCapturing(false);
        }
    }, [context]);

    const closeEntry = useCallback(() => {
        if (savingRef.current) return;
        setDrawerOpen(false);
        setPreviewOpen(false);
        setSnapshot(null);
        setActiveEntry(null);
        setPattern("");
        setViews([]);
        setExplanation("");
        setError(null);
    }, []);

    const handleSave = useCallback(async () => {
        if (!pattern.trim() || !explanation.trim() || views.length === 0) {
            setError("Please answer both questions and select at least one view.");
            return;
        }
        if (!snapshot) {
            setError("The micro-entry could not be captured. Please reopen it.");
            return;
        }
        if (savingRef.current) {
            return;
        }

        savingRef.current = true;
        setSaving(true);
        setError(null);
        try {
            const saved = await saveMicroEntry({
                participantId,
                entryId: activeEntry?.entry_id ?? null,
                screenshotDataUrl: snapshot.dataUrl,
                screenshotCapturedAt: snapshot.capturedAt,
                pattern,
                views,
                explanation,
                context: snapshot.context,
            });
            setEntries((current) => {
                const withoutSaved = current.filter(
                    (entry) => entry.entry_id !== saved.entry_id,
                );
                return [...withoutSaved, saved].sort((first, second) =>
                    first.entry_id.localeCompare(second.entry_id),
                );
            });
            setDrawerOpen(false);
            setSnapshot(null);
            setPreviewOpen(false);
            setNotice(
                activeEntry
                    ? `${saved.entry_id} saved as version ${saved.version}.`
                    : `${saved.entry_id} saved.`,
            );
        } catch (reason) {
            setError(
                reason instanceof Error
                    ? reason.message
                    : "The micro-entry could not be saved.",
            );
        } finally {
            setSaving(false);
            savingRef.current = false;
        }
    }, [
        activeEntry,
        explanation,
        participantId,
        pattern,
        snapshot,
        views,
    ]);

    const progress = Math.min(
        100,
        (entries.length / REQUIRED_ENTRY_COUNT) * 100,
    );
    const formTitle = activeEntry
        ? `Revise ${activeEntry.entry_id}`
        : `Micro-entry ${String(entries.length + 1).padStart(2, "0")}`;
    const nextVersion = activeEntry
        ? activeEntry.version_count + 1
        : 1;

    return (
        <>
            <Box
                className="micro-entry-widget"
                data-micro-entry-ui
                aria-label="Micro-entry journal"
            >
                <Paper
                    className={
                        journalOpen
                            ? "micro-entry-widget__panel micro-entry-widget__panel--open"
                            : "micro-entry-widget__panel"
                    }
                    elevation={8}
                >
                    <Box className="micro-entry-widget__header">
                        <Box>
                            <Typography sx={{ fontWeight: 750 }}>
                                Micro-entries
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                                {entries.length} of {REQUIRED_ENTRY_COUNT} observations
                            </Typography>
                        </Box>
                        {loadingEntries && <CircularProgress size={18} />}
                    </Box>
                    <LinearProgress variant="determinate" value={progress} />

                    <Box className="micro-entry-widget__entries">
                        {!loadingEntries && entries.length === 0 && (
                            <Typography variant="body2" color="text.secondary">
                                No micro-entries yet.
                            </Typography>
                        )}
                        {entries.map((entry, index) => (
                            <Button
                                key={entry.entry_id}
                                className="micro-entry-widget__entry"
                                aria-label={`Open ${entry.entry_id}`}
                                onClick={() => void openEntry(entry)}
                                disabled={capturing || saving}
                            >
                                <span className="micro-entry-widget__entry-number">
                                    {index + 1}
                                </span>
                                <span className="micro-entry-widget__entry-text">
                                    {entry.pattern}
                                </span>
                                <span className="micro-entry-widget__entry-version">
                                    v{entry.version_count}
                                </span>
                            </Button>
                        ))}
                    </Box>

                    <Button
                        fullWidth
                        variant="contained"
                        className="micro-entry-widget__new"
                        onClick={() => void openEntry(null)}
                        disabled={capturing || saving}
                    >
                        + New micro-entry
                    </Button>
                </Paper>

                <Tooltip
                    title="Micro-entry journal"
                    placement="left"
                    slotProps={{ popper: { className: "micro-entry-widget__tooltip" } }}
                >
                    <IconButton
                        disabled={capturing || saving}
                        className="micro-entry-widget__launcher"
                        aria-label="Show micro-entry journal"
                        aria-expanded={journalOpen}
                        onClick={() => setJournalOpen((current) => !current)}
                    >
                        <span className="micro-entry-widget__glyph" aria-hidden="true">
                            <span />
                            <span />
                            <span />
                        </span>
                        <span className="micro-entry-widget__count">
                            {entries.length}
                        </span>
                    </IconButton>
                </Tooltip>
            </Box>

            <Backdrop open={capturing} sx={{ zIndex: 1400, color: "#fff" }} data-micro-entry-ui>
                <Box role="status" sx={{ textAlign: "center" }}>
                    <CircularProgress color="inherit" />
                    <Typography sx={{ mt: 1 }}>Capturing your current view…</Typography>
                </Box>
            </Backdrop>

            <Drawer
                anchor="right"
                open={drawerOpen}
                onClose={closeEntry}
                data-micro-entry-ui
                slotProps={{
                    paper: {
                        className: "micro-entry-drawer",
                    },
                }}
            >
                <Box
                    className="micro-entry-drawer__content"
                >
                    <Box className="micro-entry-drawer__header">
                        <Box>
                            <Typography
                                variant="h5"
                                sx={{ fontWeight: 750 }}
                            >
                                {formTitle}
                            </Typography>
                            <Typography variant="body2" color="text.secondary">
                                Participant {participantId} · Version {nextVersion}
                            </Typography>
                        </Box>
                        <Button size="small" onClick={onChangeParticipant} disabled={saving}>
                            Change participant
                        </Button>
                    </Box>

                    <Box className="micro-entry-drawer__capture">
                        <span className="micro-entry-drawer__capture-dot" />
                        <Box>
                            <Typography
                                variant="body2"
                                sx={{ fontWeight: 700 }}
                            >
                                Your view before opening this micro-entry
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                                Recorded in: {contextLabel(snapshot?.context ?? {})}
                            </Typography>
                        </Box>
                    </Box>

                    {snapshot && (
                        <Box className="micro-entry-drawer__screenshot">
                            <button
                                type="button"
                                className="micro-entry-drawer__preview"
                                aria-label="Enlarge application screenshot"
                                onClick={() => setPreviewOpen(true)}
                            >
                                <img src={snapshot.dataUrl} alt="Application view captured before the micro-entry form opened" />
                            </button>
                            <Typography variant="caption" color="text.secondary">
                                Click to enlarge. Saved with your entry; discarded if you cancel.
                            </Typography>
                        </Box>
                    )}

                    <Box className="micro-entry-drawer__form">
                        <TextField
                            required
                            fullWidth
                            multiline
                            minRows={4}
                            label="What pattern do you notice?"
                            value={pattern}
                            disabled={saving}
                            onChange={(event) => setPattern(event.target.value)}
                            slotProps={{
                                htmlInput: { maxLength: 10000 },
                            }}
                        />

                        <Autocomplete
                            multiple
                            disabled={saving}
                            freeSolo
                            filterSelectedOptions
                            options={[...MICRO_ENTRY_VIEWS, ...views.filter((view) => !MICRO_ENTRY_VIEWS.includes(view))]}
                            groupBy={microEntryViewGroup}
                            value={views}
                            onChange={(_, value) => setViews(value)}
                            renderInput={(params) => (
                                <TextField
                                    {...params}
                                    required
                                    label="Which views or controls helped you notice this?"
                                    helperText="Select all that contributed. If a view is missing, type its name and press Enter."
                                    placeholder={views.length
                                        ? "Add another view"
                                        : "Choose views"}
                                />
                            )}
                        />

                        <TextField
                            required
                            fullWidth
                            multiline
                            minRows={5}
                            label="How would you explain this pattern?"
                            value={explanation}
                            disabled={saving}
                            onChange={(event) => setExplanation(event.target.value)}
                            slotProps={{
                                htmlInput: { maxLength: 10000 },
                            }}
                        />

                        {error && <Alert severity="error">{error}</Alert>}

                        <Box className="micro-entry-drawer__actions">
                            <Button
                                variant="text"
                                onClick={closeEntry}
                                disabled={saving}
                            >
                                Cancel
                            </Button>
                            <Button
                                variant="contained"
                                onClick={() => void handleSave()}
                                disabled={
                                    saving
                                    || !snapshot
                                    || !pattern.trim()
                                    || !explanation.trim()
                                    || views.length === 0
                                }
                            >
                                {saving
                                    ? "Saving…"
                                    : activeEntry
                                        ? `Save version ${nextVersion}`
                                        : "Save micro-entry"}
                            </Button>
                        </Box>
                    </Box>
                </Box>
            </Drawer>

            <Dialog open={previewOpen} onClose={() => setPreviewOpen(false)} maxWidth="xl" fullWidth data-micro-entry-ui>
                <DialogTitle>Application view before this micro-entry</DialogTitle>
                <DialogContent>
                    {snapshot && <img className="micro-entry-screenshot-full" src={snapshot.dataUrl} alt="Full application screenshot" />}
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setPreviewOpen(false)}>Back to micro-entry</Button>
                </DialogActions>
            </Dialog>

            <Snackbar
                open={Boolean(error) && !drawerOpen}
                autoHideDuration={7000}
                onClose={() => setError(null)}
                message={error}
                data-micro-entry-ui
            />
            <Snackbar
                open={Boolean(notice)}
                autoHideDuration={4000}
                onClose={() => setNotice(null)}
                message={notice}
                data-micro-entry-ui
            />
        </>
    );
}


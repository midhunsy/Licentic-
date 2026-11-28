// Images attached to a feedback, read through Licentic from the organization's MinIO/S3 bucket
import { useEffect, useState } from "react";
import { ImageOff, Loader2, Download } from "lucide-react";
import API from "@/api/axiosInstance";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

// One image as an object URL (the request carries the dashboard sign-in, an <img src> can't)
function useImage(feedbackId, index) {
  const [state, setState] = useState({ url: null, error: null });
  useEffect(() => {
    let url = null;
    let cancelled = false;
    API.get(`/api/feedback/${feedbackId}/images/${index}`, { responseType: "blob" })
      .then((res) => {
        if (cancelled) return;
        url = URL.createObjectURL(res.data);
        setState({ url, error: null });
      })
      .catch(async (err) => {
        let message = "Couldn't load the image";
        try {
          const text = await err.response?.data?.text?.();
          message = JSON.parse(text || "{}").message || message;
        } catch {
          // keep the general message
        }
        if (!cancelled) setState({ url: null, error: message });
      });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [feedbackId, index]);
  return state;
}

function Thumb({ feedbackId, image, onOpen }) {
  const { url, error } = useImage(feedbackId, image.index);
  if (error) {
    return (
      <div className="flex h-16 w-16 flex-col items-center justify-center rounded-lg border border-dashed border-gray-300 bg-gray-50 text-gray-400" title={`${image.name}: ${error}`}>
        <ImageOff className="h-5 w-5" />
        <span className="mt-0.5 text-[10px]">Unavailable</span>
      </div>
    );
  }
  if (!url) {
    return (
      <div className="flex h-16 w-16 items-center justify-center rounded-lg border border-gray-200 bg-gray-50">
        <Loader2 className="h-4 w-4 animate-spin text-gray-400" />
      </div>
    );
  }
  return (
    <button
      type="button"
      onClick={() => onOpen({ ...image, url })}
      className="h-16 w-16 overflow-hidden rounded-lg border border-gray-200 bg-white hover:ring-2 hover:ring-sky-400 focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:outline-none"
      aria-label={`Open image ${image.name}`}
      title={image.name}
    >
      <img src={url} alt={image.name} className="h-full w-full object-cover" />
    </button>
  );
}

export default function FeedbackImages({ feedbackId, images }) {
  const [open, setOpen] = useState(null);
  if (!images?.length) return null;
  return (
    <>
      <div className="flex flex-wrap gap-2">
        {images.map((img) => <Thumb key={img.index} feedbackId={feedbackId} image={img} onOpen={setOpen} />)}
      </div>
      <Dialog open={!!open} onOpenChange={(v) => !v && setOpen(null)}>
        <DialogContent className="max-w-4xl">
          <DialogTitle className="truncate pr-8">{open?.name}</DialogTitle>
          <DialogDescription className="sr-only">Image attached to the feedback</DialogDescription>
          {open && (
            <div className="space-y-3">
              <img src={open.url} alt={open.name} className="mx-auto max-h-[70vh] w-auto rounded-lg object-contain" />
              <div className="flex justify-end">
                <Button asChild variant="outline" size="sm">
                  <a href={open.url} download={open.name}><Download /> Download</a>
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

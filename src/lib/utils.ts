import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));

/** A file in public/, with the project's own path in front of it. */
export const asset = (file: string) => `${import.meta.env.BASE_URL}${file}`;

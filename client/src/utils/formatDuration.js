const formatDuration = (from, to) => {
    const years = to.diff(from, "year");
    const afterYears = from.add(years, "year");

    const months = to.diff(afterYears, "month");
    const afterMonths = afterYears.add(months, "month");

    const days = to.diff(afterMonths, "day");

    const parts = [];
    if (years > 0) parts.push(`${years} ปี`);
    if (months > 0) parts.push(`${months} เดือน`);
    if (days > 0) parts.push(`${days} วัน`);

    return parts.length ? parts.join(" ") : "ไม่ถึง 1 วัน";
};
export {formatDuration};
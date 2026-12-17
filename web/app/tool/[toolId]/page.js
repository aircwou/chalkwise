import { redirect } from "next/navigation";
export default async function Page({ params }) {
  const { toolId } = await params;
  redirect(
    "/#" +
      ({
        assignment: "assignment",
        rubric: "rubric",
        policy: "courses",
        prep: "materials",
      }[toolId] || "home"),
  );
}

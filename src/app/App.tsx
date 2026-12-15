import { useAuthor } from "./author";
import { AuthorDialog } from "./components/AuthorDialog";

export function App() {
  const author = useAuthor();
  if (author === undefined) return null;
  if (author === null) return <AuthorDialog author={null} />;
  return <h1>Hallo {author.name}</h1>;
}

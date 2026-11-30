const documents = [
  { id: 1, title: "doc1" },
  { id: 2, title: "doc2" },
  { id: 3, title: "doc3" },
];

const express = require("express");
const app = express();
const port = 3000;

app.use(express.json());

app.get("/", (req, res) => {
  res.send("Hello World!");
});

app.get("/documents", (req, res) => {
  res.status(200).json(documents);
});

app.get("/documents/:id", (req, res) => {
  const docId = Number(req.params.id);
  const doc = documents.find((doc) => docId === doc.id);
  if(!doc){
    res.status(404).json({ message: `Document with id ${docId} not found` });
  }
  res
    .status(200)
    .json({ message: `requested doc id is:${docId}`, document: doc });
});

app.post("/documents", (req, res) => {
  const newDocTitle = req.body.title;
  if(!newDocTitle){
    res.status(400).json({ message: "Title is required" });
  }
  const newDoc = {id: documents.length + 1, title: newDocTitle};
  documents.push(newDoc);
  res
    .status(201)
    .json({ message: `Document ${newDocTitle} created successfully` });
});

app.delete("/documents/:id",(req,res)=>{
    const docId = Number(req.params.id);
    if(!docId){
        return res.status(400).json({message:"Document Id required"});
    }
    const docIndex = documents.findIndex((doc)=>docId===doc.id);
    if(docIndex === -1){
        return res.status(404).json({message:`Document with id ${docId} not found`});
    }
    documents.splice(docIndex,1);
    res.status(200).json({message:`Document with id ${docId} deleted successfully`});
})

app.listen(port, () => {
  console.log(`Server is running on port ${port}`);
});

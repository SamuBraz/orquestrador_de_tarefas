import express from 'express';
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';


const app = express();
const ip = '127.0.0.1'
const port = 3000;

// DB

let tasks = []

//TODO: Criar um usuário no servidor para logar e esconder 
const pool = new Pool({
  user: 'postgres',
  password: '123',
  host: '0.0.0.0',
  port: 5432,
  database: 'orquestrador_de_tarefas',
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
  maxLifetimeSeconds: 60,
})

const client = await pool.connect()


// // // Helpers

const STATUS_VALIDOS = ['a fazer', 'em andamento', 'concluída'];
const CAMPOS_OBRIGATORIOS = ['Name', 'Description', 'Status', 'Dead_line'];

function isDataValida(str) {

  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str);
  if (!match) return false;

  const ano = Number(match[1]);
  const mes = Number(match[2]);
  const dia = Number(match[3]);

  
  const data = new Date(ano, mes - 1, dia);
  return (
    data.getFullYear() === ano &&
    data.getMonth() === mes - 1 &&
    data.getDate() === dia
  );
}


function verifyTaskUpload(body) {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    return { valido: false, erros: ['O body deve ser um objeto JSON.'] };
  }

  const erros = [];

  // 1. Campos obrigatórios
  for (const campo of CAMPOS_OBRIGATORIOS) {
    const valor = body[campo];
    if (valor === undefined || valor === null) {
      erros.push(`O campo "${campo}" é obrigatório.`);
    } else if (typeof valor !== 'string' || valor.trim() === '') {
      erros.push(`O campo "${campo}" deve ser um texto não vazio.`);
    }
  }

  // 2. Campos não estão no padrão da requisição
  let campos_requisicao = Object.keys(body);
  for (let campo_atual of campos_requisicao){
    if (!CAMPOS_OBRIGATORIOS.includes(campo_atual)){
      //TODO: Ajustar erro que na resposta fica /id o valor do campo atual.
      erros.push(`O campo "${campo_atual}" não está no padrão da requisição. Os campos que precisam estar presentes são: ${CAMPOS_OBRIGATORIOS.join(', ')}`);
    }
  }


  if (erros.length > 0) return { valido: false, erros };

  if (!STATUS_VALIDOS.includes(body.Status.trim().toLowerCase())) {
    erros.push(`Status inválido. Use um destes: ${STATUS_VALIDOS.join(', ')}.`);
  }

  if (!isDataValida(body.Dead_line.trim())) {
    erros.push('Dead_line inválida. Use o formato YYYY-mm-dd (ex: 2026-12-03).');
  }

  return { valido: erros.length === 0, erros };
}

// // // Routes
app.use(express.json());

app.get('/', (req, res) => {
  res.json({ name: 'tasks-api', version: '1.0.0' });
})

app.post('/tasks', async (req, res) => {
  const { valido, erros } = verifyTaskUpload(req.body);
  if (!valido) {
    return res.status(400).json({ erros });
  }

  try {
    await client.query('BEGIN');
    await client.query(`INSERT INTO tarefa (nome, descricao, status, dead_line) VALUES ('${req.body.Name}', '${req.body.Description}', '${req.body.Status}', '${req.body.Dead_line}')`);
    await client.query('COMMIT');
    return res.status(201).send(`task ${req.body.Name} criada.`);
  } catch (e) {
    await client.query('ROLLBACK');
    res.status(500).json(`Erro ao consultar tasks ${e}`)
  } finally {
    client.release(); // se esquecer, o pool "vaza" e a aplicação trava
  }

})

app.get('/tasks', async (req, res) => {
  try{
   const result = await client.query('SELECT * FROM tarefa');

    if (result['rowCount'] === 0){
      return res.status(400).json("Não existe nenhuma task ");
    }

   return res.status(200).json(result['rows']);
  } catch (e){
    res.status(500).json(`Erro ao consultar tasks ${e}`)
  }finally {
    client.release(); // se esquecer, o pool "vaza" e a aplicação trava
  }
})

app.get('/tasks/:id', async (req, res) => { 
  try{
    const result = await client.query(`SELECT * FROM tarefa WHERE id = ${req.params.id}`);
    if (result['rowCount'] === 0){
      return res.status(400).json("Não existe nenhuma task com esse id.");
    }
    return res.status(200).json(result['rows']);
  } catch (e){
    res.status(500).json(`Erro ao consultar tasks ${e}`)
  }finally {
    client.release(); // se esquecer, o pool "vaza" e a aplicação trava
  }
})

app.delete('/tasks/:id', async (req, res) => {
  try{
    await client.query('BEGIN');
    const result = await client.query(`SELECT 1 FROM tarefa WHERE id = ${req.params.id} LIMIT 1;`);
    if (result['rowCount'] === 0){
      return res.status(400).json("Não existe nenhuma task com esse id.");
    }
    await client.query(`DELETE FROM tarefa WHERE id = ${req.params.id}`)
    await client.query("COMMIT")
    return res.status(200).json("Task Apagada");
  } catch (e){
    await client.query('ROLLBACK');
    res.status(500).json(`Erro ao consultar tasks ${e}`)
  }finally {
    client.release(); // se esquecer, o pool "vaza" e a aplicação trava
  }
})

app.put('/tasks/:id', async (req, res) => {
  const { valido, erros } = verifyTaskUpload(req.body);
  if (!valido) {
    return res.status(400).json({ erros });
  }

  try {
    await client.query('BEGIN');
    await client.query(`UPDATE tarefa SET nome = '${req.body.Name}', descricao = '${req.body.Description}', status = '${req.body.Status}', dead_line = '${req.body.Dead_line}' WHERE id = ${req.params.id};`);
    await client.query('COMMIT');
    return res.status(201).send(`task ${req.body.Name} criada.`);
  } catch (e) {
    await client.query('ROLLBACK');
    res.status(500).json(`Erro ao consultar tasks ${e}`);
  } finally {
    client.release(); // se esquecer, o pool "vaza" e a aplicação trava
  }
})



app.listen(port, ip, () => {
  console.log(`Servidor rodando em http://${ip}:${port}`);
});
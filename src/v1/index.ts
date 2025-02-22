/**
 * Welcome to Cloudflare Workers! This is your first worker.
 *
 * - Run `npm run dev` in your terminal to start a development server
 * - Open a browser tab at http://localhost:8787/ to see your worker in action
 * - Run `npm run deploy` to publish your worker
 *
 * Bind resources to your worker in `wrangler.jsonc`. After adding bindings, a type definition for the
 * `Env` object can be regenerated with `npm run cf-typegen`.
 *
 * Learn more at https://developers.cloudflare.com/workers/
 */

import { encodeFunctionData, fallback, getAddress, parseUnits, parseGwei, PrepareTransactionRequestReturnType, http } from 'viem';
import { createParaAccount, createParaViemClient } from '@getpara/viem-v2-integration';
import { Para as ParaServer, Environment } from '@getpara/server-sdk';
import { erc20Abi } from 'abitype/abis';
import { sepolia } from 'viem/chains';

const gasDefaults = {
	gas: 21000n,
	maxFeePerGas: parseGwei('20'),
	maxPriorityFeePerGas: parseGwei('3'),
};
export default {
	async fetch(request, env, ctx): Promise<Response> {
		if (request.method.toUpperCase() !== 'POST') {
			return Response.json({ error: 'Only POST method is supported' }, { status: 405 });
		}
		const { to, value, contractAddress, serializedSession, decimals } = (await request.json()) as {
			to: string;
			value: string;
			contractAddress: string;
			serializedSession: string;
			decimals: number;
		};
	
	
		const para = new ParaServer(Environment.BETA, env.PARA_API_KEY_BETA as string);
		await para.importSession(serializedSession);
	
		const viemClient = createParaViemClient(para, {
			chain: sepolia,
			transport: http(),
		});
	
		try {
			let request: PrepareTransactionRequestReturnType;
	
			if (contractAddress) {
				request = await viemClient.prepareTransactionRequest({
					account: viemClient.account,
					to: getAddress(contractAddress),
					data: encodeFunctionData({
						abi: erc20Abi,
						functionName: 'transfer',
						args: [getAddress(to), parseUnits(value, decimals)],
					}),
					chain: sepolia,
					...gasDefaults,
				});
			} else {
				request = await viemClient.prepareTransactionRequest({
					account: viemClient.account,
					to: getAddress(to),
					value: parseUnits(value, decimals),
					chain: sepolia,
					...gasDefaults,
				});
			}
	
			console.log('txnRequest', request);
			const signatureResult = await viemClient.signTransaction(request as any);
			console.log('hash', signatureResult);
			const txUrl = sepolia.blockExplorers?.default.url + '/tx/' + signatureResult;
	
			return new Response(JSON.stringify({ message: 'ok', hash: signatureResult, txUrl: txUrl }));
		} catch (error) {
			console.error('ERROR::createTransactionEVM — trying to create evm transaction - ', error);
			return new Response(JSON.stringify({ message: error instanceof Error ? error.message : 'error' }), { status: 500 });
		}
	},
} satisfies ExportedHandler<Env>;
